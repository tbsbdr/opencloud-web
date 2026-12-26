import { computed, onScopeDispose, ref, unref, watch, type Ref } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import type { SpaceResource } from '@opencloud-eu/web-client'
import { useComments } from './comments'

interface Anchor {
  id: string
  from: number
  to: number
}

/**
 * Comments of the open page: anchors are `comment` marks in the text, threads are stored
 * next to the page (see useComments). Keeps the panel state and the marks in step.
 */
export function usePageComments(options: {
  editor: Ref<Editor | undefined>
  space: SpaceResource
  fileId: string
  body: Ref<HTMLElement | null>
  onError: (e: unknown) => void
}) {
  const { editor, body } = options
  const store = useComments(options.space, options.fileId)
  store.load()

  const isOpen = ref(false)
  const activeId = ref<string | null>(null)
  const draft = ref<{ quote: string; from: number; to: number } | null>(null)
  /** thread ids in the order their anchors appear on the page */
  const order = ref<string[]>([])
  const openCount = computed(
    () => Object.values(unref(store.threads)).filter((t) => !t.resolved).length
  )

  function anchors() {
    const found: Anchor[] = []
    unref(editor)?.state.doc.descendants((node, pos) => {
      node.marks
        .filter((m) => m.type.name === 'comment')
        .forEach((m) => found.push({ id: m.attrs.id, from: pos, to: pos + node.nodeSize }))
    })
    return found
  }
  function refreshOrder() {
    order.value = [...new Set(anchors().map((a) => a.id))]
  }
  // walking the document on every change is only worth it while the panel shows the order
  function onUpdate() {
    if (unref(isOpen)) {
      refreshOrder()
    }
  }
  watch(
    editor,
    (e, old) => {
      old?.off('update', onUpdate)
      e?.on('update', onUpdate)
    },
    { immediate: true }
  )
  onScopeDispose(() => unref(editor)?.off('update', onUpdate))

  /** true once saved; on failure the error is shown and the caller keeps the typed text */
  async function guard(fn: () => Promise<void>) {
    try {
      await fn()
      return true
    } catch (e) {
      options.onError(e)
      return false
    }
  }

  function open(id: string | null) {
    isOpen.value = true
    activeId.value = id
    refreshOrder()
    store.load()
  }
  function close() {
    isOpen.value = false
    activeId.value = null
    draft.value = null
  }
  /** opens a draft for the current selection */
  function start() {
    const e = unref(editor)
    if (!e || e.state.selection.empty) {
      return
    }
    const { from, to } = e.state.selection
    draft.value = { quote: e.state.doc.textBetween(from, to, ' ').slice(0, 300), from, to }
    open(null)
  }
  async function create(text: string) {
    const e = unref(editor)
    const d = unref(draft)
    if (!e || !d) {
      return false
    }
    const id = crypto.randomUUID()
    // the thread is saved before the text gets its anchor, so a failed save leaves no orphan mark
    if (!(await guard(() => store.start(id, d.quote, text)))) {
      return false
    }
    e.chain().setTextSelection({ from: d.from, to: d.to }).setMark('comment', { id }).run()
    draft.value = null
    activeId.value = id
    refreshOrder()
    return true
  }
  function select(id: string) {
    activeId.value = id
    const first = anchors().find((a) => a.id === id)
    if (first) {
      unref(editor)?.chain().setTextSelection(first.from).scrollIntoView().run()
    }
  }
  function reply(id: string, text: string) {
    return guard(() => store.reply(id, text))
  }
  /** resolving removes the anchor from the text; the thread stays in the file */
  async function resolve(id: string) {
    const e = unref(editor)
    if (e) {
      const tr = e.state.tr
      anchors()
        .filter((a) => a.id === id)
        .forEach((a) => tr.removeMark(a.from, a.to, e.schema.marks.comment.create({ id })))
      e.view.dispatch(tr)
    }
    activeId.value = null
    await guard(() => store.setResolved(id, true))
  }

  // a click on highlighted text opens its thread
  function onClick(event: MouseEvent) {
    const anchor = (event.target as HTMLElement).closest<HTMLElement>('.oc-comment')
    if (anchor?.dataset.commentId) {
      open(anchor.dataset.commentId)
    }
  }
  watch(activeId, (id) => {
    unref(body)
      ?.querySelectorAll<HTMLElement>('.oc-comment')
      .forEach((el) =>
        el.classList.toggle('oc-comment-active', !!id && el.dataset.commentId === id)
      )
  })

  return {
    threads: store.threads,
    isOpen,
    activeId,
    draft,
    order,
    openCount,
    open,
    close,
    start,
    create,
    select,
    reply,
    resolve,
    onClick
  }
}
