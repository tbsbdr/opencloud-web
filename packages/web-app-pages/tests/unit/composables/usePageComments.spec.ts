import { mock } from 'vitest-mock-extended'
import { nextTick, ref, shallowRef, unref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import {
  HttpError,
  ProjectSpaceResource,
  Resource,
  ShareSpaceResource,
  SpaceResource
} from '@opencloud-eu/web-client'
import { useMessages, useSideBar } from '@opencloud-eu/web-pkg'
import {
  findCommentAnchors,
  type TextEditorInstance,
  useTextEditor
} from '@opencloud-eu/web-pkg/editor'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import type { CommentThread } from '../../../src/helpers/comments'
import { type PageComments, usePageComments } from '../../../src/composables/usePageComments'

const path = '/.pages/comments-note.json'
const note = { id: 'note', fileId: 'note', name: 'note.ocnote' } as Resource
const other = { id: 'other', fileId: 'other', name: 'other.ocnote' } as Resource
const projectSpace = mock<ProjectSpaceResource>({ driveType: 'project' })

function getThread(text: string, options: Partial<CommentThread> = {}): CommentThread {
  const message = { id: text, author: 'Ada', authorId: 'ada', text, at: '2026-01-01T00:00:00Z' }
  return { quote: text, resolved: false, messages: [message], ...options }
}

describe('usePageComments', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  it('loads nothing before somebody wants to see comments', async () => {
    const { webdav } = setup()
    await flushPromises()
    expect(webdav.getFileContents).not.toHaveBeenCalled()
  })

  describe('availability', () => {
    it.each([
      { name: 'Markdown', file: { ...note, name: 'note.md' } as Resource, space: projectSpace },
      { name: 'a vault', file: { ...note, isInVault: true } as Resource, space: projectSpace },
      { name: 'a share', file: note, space: mock<ShareSpaceResource>({ driveType: 'share' }) },
      {
        name: 'a public link',
        file: note,
        space: mock<SpaceResource>({ driveType: 'public' })
      },
      { name: 'a folder without page', file: undefined, space: projectSpace }
    ])('has no comments in $name', async ({ file, space }) => {
      const { comments, editor, webdav } = setup({ file, space })
      expect(comments.isAvailable).toBe(false)
      expect(unref(editor.state.viewActions)).toEqual([])
      await comments.load()
      expect(webdav.getFileContents).not.toHaveBeenCalled()
    })
    it('lets users read who can not write', () => {
      const { comments, editor } = setup({ readonly: true })
      expect(comments.isAvailable).toBe(true)
      expect(comments.canWrite).toBe(false)
      expect(unref(editor.state.viewActions)).toEqual([])
    })
  })

  describe('writing', () => {
    it('stores the comment and marks its text', async () => {
      const { comments, editor, files, getAnchors, start } = setup()
      start(5, 8)
      expect(comments.draft).toEqual({ quote: 'two' })
      expect(unref(editor.editor).state.selection.empty).toBe(true)
      expect(useSideBar().openSideBarPanel).toHaveBeenCalledWith('page-comments')

      expect(await comments.create('Really?')).toBe(true)
      const [{ id, from, to }] = getAnchors()
      expect([from, to]).toEqual([5, 8])
      expect(files.read()[id]).toMatchObject({
        quote: 'two',
        resolved: false,
        messages: [{ text: 'Really?', author: 'Ada', authorId: 'ada' }]
      })
      expect(comments.draft).toBeNull()
      expect(comments.activeId).toBe(id)
    })
    it('finds the text again when it moved meanwhile', async () => {
      const { comments, editor, getAnchors, start } = setup()
      start(5, 8)
      unref(editor.editor).commands.insertContentAt(1, 'now ')
      const creation = comments.create('Really?')
      unref(editor.editor).commands.insertContentAt(1, 'and ')
      await creation
      expect(getAnchors()).toMatchObject([{ from: 13, to: 16 }])
    })
    it('marks nothing if the text is gone', async () => {
      const { comments, editor, getAnchors, start } = setup()
      start(5, 8)
      unref(editor.editor).commands.deleteRange({ from: 4, to: 9 })
      expect(await comments.create('Really?')).toBe(true)
      expect(getAnchors()).toEqual([])
      expect(comments.openThreads).toHaveLength(1)
    })
    it('leaves the mark alone when the user goes back', async () => {
      const { comments, editor, getAnchors, start } = setup()
      unref(editor.editor).commands.insertContentAt(14, ' four')
      start(5, 8)
      await comments.create('Really?')
      unref(editor.editor).commands.undo()
      expect(unref(editor.editor).getText()).toBe('one two three')
      expect(getAnchors()).toHaveLength(1)

      await comments.resolve(comments.openThreads[0].id)
      unref(editor.editor).commands.undo()
      expect(getAnchors()).toEqual([])
    })
    it('ignores another start and a cancel while a comment gets stored', async () => {
      const { comments, getAnchors, start } = setup()
      start(5, 8)
      const creation = comments.create('Really?')
      start(1, 4)
      comments.discardDraft()
      expect(comments.draft).toEqual({ quote: 'two' })
      await creation
      expect(getAnchors()).toMatchObject([{ from: 5, to: 8 }])
      expect(comments.draft).toBeNull()
    })
    it('keeps what the user wrote until it is stored or discarded', async () => {
      const { comments, file, files, start } = setup({ threads: { a: getThread('one') } })
      await comments.load()
      start(5, 8)
      comments.draftText = 'new'
      comments.answers.a = 'answer'
      file.value = other
      await nextTick()
      expect(comments.draftText).toBe('')
      file.value = note
      await comments.load()
      expect(comments.draftText).toBe('new')

      files.failWith = 507
      await comments.reply('a', 'answer')
      expect(comments.answers.a).toBe('answer')
      files.failWith = 0
      await comments.reply('a', 'answer')
      expect(comments.answers.a).toBeUndefined()

      start(5, 8)
      comments.discardDraft()
      expect(comments.draftText).toBe('')
    })
    it('tells when the comment to answer is gone', async () => {
      const { comments, files } = setup({ threads: { a: getThread('one') } })
      await comments.load()
      files.write({})
      expect(await comments.reply('a', 'mine')).toBe(false)
      expect(useMessages().showErrorMessage).toHaveBeenCalledTimes(1)
    })
    it('keeps the draft and marks nothing if it could not be stored', async () => {
      const { comments, files, getAnchors, start } = setup()
      files.failWith = 507
      start(5, 8)
      expect(await comments.create('Really?')).toBe(false)
      expect(comments.draft).toEqual({ quote: 'two' })
      expect(getAnchors()).toEqual([])
      expect(useMessages().showErrorMessage).toHaveBeenCalledTimes(1)
    })
    it('needs some text', () => {
      const { comments, start } = setup()
      start(5, 5)
      expect(comments.draft).toBeNull()
    })
    it('adds an answer to what others wrote meanwhile', async () => {
      const { comments, files } = setup({ threads: { a: getThread('one') } })
      await comments.load()
      const thread = getThread('one')
      thread.messages.push(getThread('from Bob').messages[0])
      files.write({ a: thread })
      await comments.reply('a', 'mine')
      const texts = files.read().a.messages.map(({ text }) => text)
      expect(texts).toEqual(['one', 'from Bob', 'mine'])
    })
  })

  it('removes the mark of a resolved comment and keeps the others', async () => {
    const { comments, editor, files, getAnchors, start } = setup()
    start(1, 8)
    await comments.create('first')
    start(5, 14)
    await comments.create('second')
    const [first, second] = comments.openThreads.map(({ id }) => id)
    await comments.resolve(first)
    expect(getAnchors().every(({ id }) => id === second)).toBe(true)
    expect(unref(editor.editor).getText()).toBe('one two three')
    expect(files.read()[first].resolved).toBe(true)
    expect(comments.openThreads.map(({ id }) => id)).toEqual([second])
    expect(comments.resolvedThreads.map(({ id }) => id)).toEqual([first])
  })
  it('keeps the mark if a comment could not be resolved', async () => {
    const { comments, files, getAnchors, start } = setup()
    start(5, 8)
    await comments.create('first')
    files.failWith = 507
    await comments.resolve(comments.openThreads[0].id)
    expect(getAnchors()).toHaveLength(1)
  })
  it('sorts by the text, comments without one come last', async () => {
    const { comments, editor } = setup({
      threads: { gone: getThread('gone'), b: getThread('b'), a: getThread('a') }
    })
    await comments.load()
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

  it('does not show the comments of the page before', async () => {
    const { comments, file, start } = setup({ threads: { a: getThread('one') } })
    await comments.load()
    start(5, 8)
    const load = comments.load()
    file.value = other
    await load
    await flushPromises()
    expect(comments.openThreads).toEqual([])
    expect(comments.draft).toBeNull()
    expect(comments.state).toBe('loading')
  })
  it('tells when a file is broken and never overwrites it', async () => {
    const { comments, files, webdav } = setup()
    files.content = '{"threads":'
    await comments.load()
    expect(comments.state).toBe('failed')
    expect(await comments.reply('a', 'text')).toBe(false)
    expect(webdav.putFileContents).not.toHaveBeenCalled()
  })
})

function getError(statusCode: number) {
  return new HttpError('', { status: statusCode } as Response, statusCode)
}

function setup({
  space = projectSpace,
  readonly = false,
  threads = undefined,
  ...options
}: {
  file?: Resource
  space?: SpaceResource
  readonly?: boolean
  threads?: Record<string, CommentThread>
} = {}) {
  const file = shallowRef('file' in options ? options.file : note)
  const files = {
    content: threads && JSON.stringify({ threads }),
    failWith: 0,
    read: () => JSON.parse(files.content).threads as Record<string, CommentThread>,
    write: (value: Record<string, CommentThread>) => {
      files.content = JSON.stringify({ threads: value })
    }
  }
  const mocks = defaultComponentMocks()
  const { webdav } = mocks.$clientService
  vi.mocked(webdav.getFileContents).mockImplementation((_space, { path: filePath }) =>
    files.content && filePath === path
      ? Promise.resolve({ body: files.content, headers: { ETag: '1' } } as any)
      : Promise.reject(getError(404))
  )
  vi.mocked(webdav.putFileContents).mockImplementation((_space, { content }) => {
    if (files.failWith) {
      return Promise.reject(getError(files.failWith))
    }
    files.content = content as string
    return Promise.resolve(mock<Resource>())
  })

  let comments: PageComments
  let editor: TextEditorInstance
  getComposableWrapper(
    () => {
      const content = {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'one two three' }] }]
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
    unref(editor.state.viewActions)[0].toolbarAction(unref(editor.editor))
  }
  const getAnchors = () => findCommentAnchors(unref(editor.editor).state.doc)
  return { comments, editor, file, files, getAnchors, start, webdav }
}
