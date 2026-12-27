import { computed, onScopeDispose, reactive, ref, shallowRef, unref, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import { isPublicSpaceResource, Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useSideBar, useUserStore } from '@opencloud-eu/web-pkg'
import {
  type EditorAction,
  findCommentAnchors,
  type TextEditorInstance
} from '@opencloud-eu/web-pkg/editor'
import { getCommentPropertyName, getCommentThreads, type PageComment } from '../helpers/comments'
import { commentsPanelName, isNoteName } from '../helpers/pages'
import { type Editor, trackRange } from '../helpers/trackRange'

const maxQuoteLength = 300

/**
 * The comments of the open page. They are properties of the note, marks in its text tell where they
 * belong. Who can read the file can also read them.
 */
export function usePageComments({
  space,
  file,
  textEditor
}: {
  space: () => SpaceResource
  file: () => Resource | undefined
  /** the editor of the open file, null until it is there */
  textEditor: () => TextEditorInstance | null | undefined
}) {
  const { $gettext } = useGettext()
  const userStore = useUserStore()
  const sideBar = useSideBar()

  const fileId = computed(() => file()?.fileId)

  // Markdown has no place for them, and visitors of a public link are not meant
  const isAvailable = computed(
    () => !!file() && isNoteName(file().name) && !isPublicSpaceResource(space())
  )
  const canWrite = computed(
    () => unref(isAvailable) && !!textEditor() && !unref(textEditor().readonly)
  )

  const threads = computed(() => getCommentThreads(unref(textEditor()?.properties) ?? {}))
  const activeId = ref<string | null>(null)
  const draft = shallowRef<{ quote: string } | null>(null)
  // what the user writes, so it is still there when they come back to it
  const answers = ref<Record<string, string>>({})
  const draftTexts = ref<Record<string, string>>({})
  const draftText = computed({
    get: () => unref(draftTexts)[unref(fileId)] ?? '',
    set: (text) => {
      draftTexts.value[unref(fileId)] = text
    }
  })

  function createComment(text: string): PageComment {
    return {
      author: userStore.user.displayName,
      authorId: userStore.user.id,
      text,
      at: new Date().toISOString()
    }
  }

  // the text a new comment is about
  let target: { editor: Editor; range: ReturnType<typeof trackRange> } | null = null
  function cancelDraft() {
    target?.range.stop()
    target = null
    draft.value = null
  }
  function discardDraft() {
    draftText.value = ''
    cancelDraft()
  }

  /** Lets the user write a comment on the selected text. */
  function startDraft(editor: Editor) {
    const { doc, selection } = editor.state
    const { from, to } = selection
    const quote = doc.textBetween(from, to, ' ').trim().slice(0, maxQuoteLength)
    if (!quote) {
      return
    }
    cancelDraft()
    target = { editor, range: trackRange(editor, { from, to }) }
    // hides the menu of the selected text
    editor.commands.setTextSelection(to)
    setActive(null)
    draft.value = { quote }
    sideBar.openSideBarPanel(commentsPanelName)
  }

  function create(text: string) {
    const { quote } = unref(draft)
    const { editor, range: trackedRange } = target
    const id = crypto.randomUUID()
    textEditor().setProperty(getCommentPropertyName(id), { ...createComment(text), quote })
    const range = trackedRange.getRange()
    if (range) {
      editor.commands.command(({ tr }) => {
        // undoing it would only remove the mark
        tr.setMeta('addToHistory', false)
        tr.addMark(range.from, range.to, editor.schema.marks.comment.create({ id }))
        return true
      })
    }
    discardDraft()
    setActive(id)
  }

  function reply(id: string, text: string) {
    textEditor().setProperty(getCommentPropertyName(crypto.randomUUID()), {
      ...createComment(text),
      replyTo: id
    })
    delete answers.value[id]
  }

  /** The comment stays in the note, but the text doesn't show it anymore. */
  function resolve(id: string) {
    const name = getCommentPropertyName(id)
    const comment = unref(textEditor().properties)[name] as PageComment
    textEditor().setProperty(name, { ...comment, resolved: true })
    getEditor().commands.command(({ tr, state: { doc, schema } }) => {
      tr.setMeta('addToHistory', false)
      findCommentAnchors(doc)
        .filter((anchor) => anchor.id === id)
        .forEach(({ from, to }) => tr.removeMark(from, to, schema.marks.comment.create({ id })))
      return true
    })
    if (unref(activeId) === id) {
      setActive(null)
    }
  }

  function getEditor() {
    return unref(textEditor()?.editor)
  }

  function setActive(id: string | null) {
    activeId.value = id
    getEditor()?.commands.setActiveComment(id)
  }

  /** Shows the text of a comment. */
  function select(id: string) {
    setActive(id)
    getEditor()
      ?.view.dom.querySelector(`[data-comment-id="${CSS.escape(id)}"]`)
      ?.scrollIntoView({ block: 'center' })
  }

  /** Shows the comment of the clicked text. The cursor stays where the user put it. */
  function onTextClick({ target }: MouseEvent) {
    const mark = (target as HTMLElement).closest<HTMLElement>('[data-comment-id]')
    const isSelecting = getEditor()?.state.selection.empty === false
    if (mark && !isSelecting && unref(isAvailable)) {
      setActive(mark.dataset.commentId)
      sideBar.setActiveSideBarPanel(commentsPanelName)
      sideBar.isSideBarOpen = true
    }
  }

  // only looked up while somebody sees the comments
  const doc = computed(() => getEditor()?.state.doc)
  const ranks = computed(() => {
    const ids = unref(doc) ? findCommentAnchors(unref(doc)).map(({ id }) => id) : []
    return new Map([...new Set(ids)].map((id, index) => [id, index]))
  })
  /** In the order of the text, those whose text is gone come last. */
  const openThreads = computed(() =>
    Object.entries(unref(threads))
      .filter(([, { resolved }]) => !resolved)
      .map(([id, thread]) => ({ id, thread, rank: unref(ranks).get(id) ?? Infinity }))
      .sort((a, b) => (a.rank === b.rank ? 0 : a.rank - b.rank))
  )
  const resolvedThreads = computed(() =>
    Object.entries(unref(threads))
      .filter(([, { resolved }]) => resolved)
      .map(([id, thread]) => ({ id, thread }))
  )

  watch(fileId, () => {
    cancelDraft()
    activeId.value = null
  })

  const action: EditorAction = {
    id: 'comment',
    title: $gettext('Comment'),
    icon: 'chat-new',
    iconFillType: 'line',
    toolbarAction: startDraft
  }
  /** For the menus of selected text and of blocks. */
  const actions = computed(() => (unref(canWrite) ? [action] : []))
  onScopeDispose(cancelDraft)

  return reactive({
    fileId,
    isAvailable,
    canWrite,
    actions,
    activeId,
    draft,
    openThreads,
    resolvedThreads,
    draftText,
    answers,
    discardDraft,
    create,
    reply,
    resolve,
    select,
    onTextClick
  })
}

export type PageComments = ReturnType<typeof usePageComments>
