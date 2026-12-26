import { computed, onScopeDispose, reactive, ref, shallowRef, unref, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import {
  isPublicSpaceResource,
  isShareSpaceResource,
  Resource,
  SpaceResource,
  urlJoin
} from '@opencloud-eu/web-client'
import { useMessages, useSideBar, useUserStore } from '@opencloud-eu/web-pkg'
import {
  type EditorAction,
  findCommentAnchors,
  type TextEditorInstance
} from '@opencloud-eu/web-pkg/editor'
import {
  type CommentMessage,
  type CommentThread,
  getCommentsFileName,
  type PageCommentsFile,
  parseComments
} from '../helpers/comments'
import { commentsPanelName, isNoteName } from '../helpers/pages'
import { type Editor, trackRange } from '../helpers/trackRange'
import { assetsPath, useAssetsFolder } from './useAssetsFolder'
import { useJsonFile } from './useJsonFile'

const maxQuoteLength = 300

/**
 * The comments of the open page. Its text only holds marks with their ids, the comments are in a
 * file next to it. They get loaded when somebody wants to see them.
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
  const { showErrorMessage } = useMessages()
  const { readJson, changeJson } = useJsonFile()
  const { ensureAssetsFolder } = useAssetsFolder()
  const userStore = useUserStore()
  const sideBar = useSideBar()

  const fileId = computed(() => file()?.fileId)

  // Markdown can't tell where a comment belongs. Who only has a share can't reach the file with the
  // comments, and it would show what is in a vault.
  const isAvailable = computed(
    () =>
      !!file() &&
      isNoteName(file().name) &&
      !file().isInVault &&
      !isShareSpaceResource(space()) &&
      !isPublicSpaceResource(space())
  )
  const canWrite = computed(
    () => unref(isAvailable) && !!textEditor() && !unref(textEditor().readonly)
  )

  const threads = ref<Record<string, CommentThread>>({})
  const state = ref<'loading' | 'ready' | 'failed'>('loading')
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

  function getFile(id: string) {
    return {
      space: space(),
      path: urlJoin(assetsPath, getCommentsFileName(id)),
      parse: parseComments,
      createEmpty: (): PageCommentsFile => ({ threads: {} })
    }
  }

  async function load() {
    const id = unref(fileId)
    if (!unref(isAvailable)) {
      return
    }
    try {
      const { data } = await readJson(getFile(id))
      if (id === unref(fileId)) {
        threads.value = data.threads
        state.value = 'ready'
      }
    } catch (error) {
      console.error(error)
      if (id === unref(fileId)) {
        state.value = 'failed'
      }
    }
  }

  /** Resolves to false if it failed, the user keeps what they wrote then. */
  async function store(change: (threads: Record<string, CommentThread>) => void) {
    // the user can go to another page or space meanwhile
    const id = unref(fileId)
    const commentsFile = getFile(id)
    try {
      await ensureAssetsFolder(commentsFile.space)
      const data = await changeJson(commentsFile, ({ threads }) => change(threads))
      if (id === unref(fileId)) {
        threads.value = data.threads
        state.value = 'ready'
      }
      return true
    } catch (error) {
      console.error(error)
      showErrorMessage({ title: $gettext('Failed to save the comment'), errors: [error] })
      return false
    }
  }

  function createMessage(text: string): CommentMessage {
    return {
      id: crypto.randomUUID(),
      author: userStore.user.displayName,
      authorId: userStore.user.id,
      text,
      at: new Date().toISOString()
    }
  }

  // the text a new comment is about
  let target: { editor: Editor; range: ReturnType<typeof trackRange> } | null = null
  let isCreating = false
  function cancelDraft() {
    target?.range.stop()
    target = null
    draft.value = null
  }
  function discardDraft() {
    if (!isCreating) {
      draftText.value = ''
      cancelDraft()
    }
  }

  /** Lets the user write a comment on the selected text. */
  function startDraft(editor: Editor) {
    const { doc, selection } = editor.state
    const { from, to } = selection
    const quote = doc.textBetween(from, to, ' ').trim().slice(0, maxQuoteLength)
    if (!quote || isCreating) {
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

  async function create(text: string) {
    const { quote } = unref(draft)
    const ownTarget = target
    const draftFileId = unref(fileId)
    const id = crypto.randomUUID()
    const message = createMessage(text)
    isCreating = true
    // first, so there is never a mark without a comment
    const isStored = await store((threads) => {
      threads[id] = { quote, resolved: false, messages: [message] }
    })
    isCreating = false
    if (!isStored) {
      return false
    }
    delete draftTexts.value[draftFileId]
    const { editor } = ownTarget
    const range = ownTarget.range.getRange()
    if (range) {
      editor.commands.command(({ tr }) => {
        // undoing it would only remove the mark
        tr.setMeta('addToHistory', false)
        tr.addMark(range.from, range.to, editor.schema.marks.comment.create({ id }))
        return true
      })
    }
    // unless the user went to another page
    if (target === ownTarget) {
      cancelDraft()
      setActive(id)
    }
    return true
  }

  async function reply(id: string, text: string) {
    const message = createMessage(text)
    const isStored = await store((threads) => {
      if (!threads[id]) {
        throw new Error($gettext('This comment does not exist anymore'))
      }
      threads[id].messages.push(message)
    })
    if (isStored) {
      delete answers.value[id]
    }
    return isStored
  }

  /** The comment stays in the file, but the text doesn't show it anymore. */
  async function resolve(id: string) {
    const editor = getEditor()
    const isStored = await store((threads) => {
      if (threads[id]) {
        threads[id].resolved = true
      }
    })
    if (!isStored || !editor || editor.isDestroyed) {
      return
    }
    editor.commands.command(({ tr, state: { doc, schema } }) => {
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
    threads.value = {}
    state.value = 'loading'
    activeId.value = null
  })

  const action: EditorAction = {
    id: 'comment',
    title: $gettext('Comment'),
    icon: 'chat-new',
    iconFillType: 'line',
    toolbarAction: startDraft
  }
  watch(
    [() => textEditor(), canWrite],
    ([instance]) => {
      if (instance?.state.viewActions) {
        instance.state.viewActions.value = unref(canWrite) ? [action] : []
      }
    },
    { immediate: true }
  )
  onScopeDispose(cancelDraft)

  return reactive({
    fileId,
    isAvailable,
    canWrite,
    state,
    activeId,
    draft,
    openThreads,
    resolvedThreads,
    load,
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
