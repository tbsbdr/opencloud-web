import { mock } from 'vitest-mock-extended'
import { nextTick, ref, shallowRef, unref } from 'vue'
import {
  ProjectSpaceResource,
  Resource,
  ShareSpaceResource,
  SpaceResource
} from '@opencloud-eu/web-client'
import { useSideBar } from '@opencloud-eu/web-pkg'
import {
  findCommentAnchors,
  type NoteProperties,
  type TextEditorInstance,
  useTextEditor
} from '@opencloud-eu/web-pkg/editor'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import type { PageComment } from '../../../src/helpers/comments'
import { type PageComments, usePageComments } from '../../../src/composables/usePageComments'

const note = { id: 'note', fileId: 'note', name: 'note.ocnote' } as Resource
const other = { id: 'other', fileId: 'other', name: 'other.ocnote' } as Resource
const projectSpace = mock<ProjectSpaceResource>({ driveType: 'project' })

const at = '2026-01-01T00:00:00Z'
function getComment(text: string, options: Partial<PageComment> = {}): PageComment {
  return { author: 'Ada', authorId: 'ada', text, at, quote: text, ...options }
}

describe('usePageComments', () => {
  describe('availability', () => {
    it.each([
      { name: 'Markdown', file: { ...note, name: 'note.md' } as Resource, space: projectSpace },
      {
        name: 'a public link',
        file: note,
        space: mock<SpaceResource>({ driveType: 'public' })
      },
      { name: 'a folder without page', file: undefined, space: projectSpace }
    ])('has no comments in $name', ({ file, space }) => {
      const { comments } = setup({ file, space })
      expect(comments.isAvailable).toBe(false)
      expect(comments.actions).toEqual([])
    })
    it('has comments in a share, they are part of the file', () => {
      const { comments } = setup({
        space: mock<ShareSpaceResource>({ driveType: 'share' }),
        properties: { 'comment:a': getComment('one') }
      })
      expect(comments.openThreads).toHaveLength(1)
      expect(comments.canWrite).toBe(true)
    })
    it('lets users read who can not write', () => {
      const { comments } = setup({ readonly: true })
      expect(comments.isAvailable).toBe(true)
      expect(comments.canWrite).toBe(false)
      expect(comments.actions).toEqual([])
    })
  })

  describe('writing', () => {
    it('stores the comment in the note and marks its text', () => {
      const { comments, editor, getAnchors, start } = setup()
      start(5, 8)
      expect(comments.draft).toEqual({ quote: 'two' })
      expect(unref(editor.editor).state.selection.empty).toBe(true)
      expect(useSideBar().openSideBarPanel).toHaveBeenCalledWith('page-comments')

      comments.create('Really?')
      const [{ id, from, to }] = getAnchors()
      expect([from, to]).toEqual([5, 8])
      expect(JSON.parse(editor.getContent()).properties[`comment:${id}`]).toMatchObject({
        quote: 'two',
        text: 'Really?',
        author: 'Ada',
        authorId: 'ada'
      })
      expect(comments.draft).toBeNull()
      expect(comments.activeId).toBe(id)
    })
    it('finds the text again when it moved meanwhile', () => {
      const { comments, editor, getAnchors, start } = setup()
      start(5, 8)
      unref(editor.editor).commands.insertContentAt(1, 'now ')
      comments.create('Really?')
      expect(getAnchors()).toMatchObject([{ from: 9, to: 12 }])
    })
    it('marks nothing if the text is gone', () => {
      const { comments, editor, getAnchors, start } = setup()
      start(5, 8)
      unref(editor.editor).commands.deleteRange({ from: 4, to: 9 })
      comments.create('Really?')
      expect(getAnchors()).toEqual([])
      expect(comments.openThreads).toHaveLength(1)
    })
    it('leaves mark and comment alone when the user goes back', () => {
      const { comments, editor, getAnchors, start } = setup()
      unref(editor.editor).commands.insertContentAt(14, ' four')
      start(5, 8)
      comments.create('Really?')
      unref(editor.editor).commands.undo()
      expect(unref(editor.editor).getText()).toBe('one two three')
      expect(getAnchors()).toHaveLength(1)

      comments.resolve(comments.openThreads[0].id)
      unref(editor.editor).commands.undo()
      expect(getAnchors()).toEqual([])
    })
    it('keeps what the user wrote until it is stored or discarded', async () => {
      const { comments, file, start } = setup({ properties: { 'comment:a': getComment('one') } })
      start(5, 8)
      comments.draftText = 'new'
      comments.answers.a = 'answer'
      file.value = other
      await nextTick()
      expect(comments.draftText).toBe('')
      expect(comments.draft).toBeNull()
      file.value = note
      await nextTick()
      expect(comments.draftText).toBe('new')

      comments.reply('a', 'answer')
      expect(comments.answers.a).toBeUndefined()

      start(5, 8)
      comments.discardDraft()
      expect(comments.draftText).toBe('')
    })
    it('needs some text', () => {
      const { comments, start } = setup()
      start(5, 5)
      expect(comments.draft).toBeNull()
    })
    it('adds an answer to what others wrote meanwhile', () => {
      const { comments, editor } = setup({ properties: { 'comment:a': getComment('one') } })
      editor.setProperty('comment:b', getComment('from Bob', { replyTo: 'a' }))
      comments.reply('a', 'mine')
      const texts = comments.openThreads[0].thread.messages.map(({ text }) => text)
      expect(texts).toEqual(['one', 'from Bob', 'mine'])
    })
  })

  it('removes the mark of a resolved comment and keeps the others', () => {
    const { comments, editor, getAnchors, start } = setup()
    start(1, 8)
    comments.create('first')
    start(5, 14)
    comments.create('second')
    const [first, second] = comments.openThreads.map(({ id }) => id)
    comments.resolve(first)
    expect(getAnchors().every(({ id }) => id === second)).toBe(true)
    expect(unref(editor.editor).getText()).toBe('one two three')
    expect(comments.openThreads.map(({ id }) => id)).toEqual([second])
    expect(comments.resolvedThreads.map(({ id }) => id)).toEqual([first])
  })
  it('sorts by the text, comments without one come last', () => {
    const { comments, editor } = setup({
      properties: {
        'comment:gone': getComment('gone'),
        'comment:b': getComment('b'),
        'comment:a': getComment('a')
      }
    })
    const mark = (id: string, from: number, to: number) =>
      unref(editor.editor).chain().setTextSelection({ from, to }).setMark('comment', { id }).run()
    mark('b', 5, 8)
    mark('a', 1, 4)
    expect(comments.openThreads.map(({ id }) => id)).toEqual(['a', 'b', 'gone'])
  })

  describe('a click on the text', () => {
    function click(comments: PageComments, html: string) {
      const element = document.createElement('div')
      element.innerHTML = html
      comments.onTextClick({ target: element.querySelector('b') } as unknown as MouseEvent)
    }
    it('shows its comment', () => {
      const { comments } = setup()
      click(comments, '<span data-comment-id="a"><b>text</b></span>')
      expect(comments.activeId).toBe('a')
      expect(useSideBar().isSideBarOpen).toBe(true)
      expect(useSideBar().setActiveSideBarPanel).toHaveBeenCalledWith('page-comments')
    })
    it('does nothing without a comment, or while selecting', () => {
      const { comments, editor } = setup()
      click(comments, '<b>text</b>')
      expect(comments.activeId).toBeNull()

      unref(editor.editor).commands.setTextSelection({ from: 1, to: 4 })
      click(comments, '<span data-comment-id="a"><b>text</b></span>')
      expect(comments.activeId).toBeNull()
    })
  })
})

function setup({
  space = projectSpace,
  readonly = false,
  properties = {},
  ...options
}: {
  file?: Resource
  space?: SpaceResource
  readonly?: boolean
  properties?: NoteProperties
} = {}) {
  const file = shallowRef('file' in options ? options.file : note)
  const mocks = defaultComponentMocks()

  let comments: PageComments
  let editor: TextEditorInstance
  getComposableWrapper(
    () => {
      const content = {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'one two three' }] }],
        properties
      }
      editor = useTextEditor({
        contentType: 'tiptap-json',
        modelValue: ref(JSON.stringify(content)),
        readonly
      })
      comments = usePageComments({
        space: () => space,
        file: () => unref(file),
        textEditor: () => editor
      })
    },
    {
      mocks,
      provide: mocks,
      pluginOptions: {
        piniaOptions: { userState: { user: { id: 'ada', displayName: 'Ada' } as any } }
      }
    }
  )
  function start(from: number, to: number) {
    unref(editor.editor).commands.setTextSelection({ from, to })
    comments.actions[0].toolbarAction(unref(editor.editor))
  }
  const getAnchors = () => findCommentAnchors(unref(editor.editor).state.doc)
  return { comments, editor, file, getAnchors, start }
}
