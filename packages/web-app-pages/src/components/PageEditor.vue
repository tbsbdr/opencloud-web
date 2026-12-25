<template>
  <div class="pages-editor" @keydown.esc.stop @paste.capture="onPaste" @keydown.capture="onKeydown">
    <page-header
      :space="space"
      :resource="resource"
      :title="title"
      :collaborators="textEditor.collaborators.value ?? []"
      :yjs-status="yjsStatus"
      :toolbar-visible="toolbarVisible"
      :comment-count="openCount"
      @publish="publishOpen = true"
      @print="print"
      @toggle-toolbar="toggleToolbar"
      @shortcuts="showShortcuts"
      @comments="openComments(null)"
    />
    <publish-panel
      v-if="publishOpen"
      :space="space"
      :resource="resource"
      :title="title"
      @close="publishOpen = false"
    />
    <comments-panel
      v-if="commentsOpen"
      :threads="comments.threads.value"
      :order="commentOrder"
      :active-id="activeComment"
      :draft="draft"
      @close="closeComments"
      @cancel="draft = null"
      @select="selectComment"
      @create="createComment"
      @reply="(id, text) => guardComments(() => comments.reply(id, text))"
      @resolve="resolveComment"
    />
    <div class="pages-scroll">
      <div v-if="coverStyle" class="pages-cover" :style="coverStyle" />
      <article class="pages-article">
        <div class="pages-head">
          <page-decoration
            v-if="!isReadOnly"
            :meta="pageMeta"
            :has-cover="!!coverStyle"
            @change="changeMeta"
            @upload-cover="onUploadCover"
          />
          <div v-if="pageMeta.icon" class="pages-icon" aria-hidden="true">{{ pageMeta.icon }}</div>
          <label class="sr-only" for="pages-title" v-text="$gettext('Page title')" />
          <input
            id="pages-title"
            v-model="title"
            class="pages-title"
            :readonly="isReadOnly || isSpaceHome"
            :placeholder="$gettext('Untitled')"
            @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
            @blur="rename"
          />
        </div>
        <div
          ref="bodyRef"
          class="pages-body"
          :class="{ 'pages-drop': dropActive }"
          @click.capture="onBodyClick"
          @dragover="onDragOver"
          @dragleave="dropActive = false"
          @drop.capture="onDrop"
        >
          <TextEditorProvider :editor="textEditor">
            <div v-if="toolbarVisible" class="pages-toolbar"><TextEditorToolbar /></div>
            <TextEditorContent />
            <selection-toolbar
              v-if="!isReadOnly && !toolbarVisible"
              :editor="textEditor.editor.value"
              :container="bodyRef"
              @comment="startComment"
            />
            <link-suggest
              v-if="!isReadOnly"
              ref="suggest"
              :editor="textEditor.editor.value"
              :container="bodyRef"
              :space="space"
              :resource="resource"
            />
            <url-paste-menu
              v-if="!isReadOnly"
              ref="pasteMenu"
              :editor="textEditor.editor.value"
              :container="bodyRef"
            />
            <block-menu
              v-if="!isReadOnly"
              ref="blockMenu"
              :editor="textEditor.editor.value"
              @comment="startComment"
            />
          </TextEditorProvider>
        </div>
        <div class="pages-head">
          <template-bar v-if="!isReadOnly && textEditor.isEmpty.value" @pick="applyTemplate" />
          <page-backlinks :space="space" :resource="resource" />
          <folder-children
            v-if="resource.name === INDEX_FILE"
            :space="space"
            :folder="dirname(resource.path)"
          />
        </div>
      </article>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, markRaw, onBeforeUnmount, ref, toRef, unref, useTemplateRef, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import type * as Y from 'yjs'
import type { Awareness } from 'y-protocols/awareness'
import { isShareSpaceResource } from '@opencloud-eu/web-client'
import {
  useAuthStore,
  useMentionUsers,
  useMessages,
  useModals,
  useRouter,
  type YjsStatus
} from '@opencloud-eu/web-pkg'
import {
  useTextEditor,
  TextEditorProvider,
  TextEditorContent,
  TextEditorToolbar,
  type TextEditorMentionsOptions
} from '@opencloud-eu/web-pkg/editor'
import {
  INDEX_FILE,
  PageMeta,
  dirname,
  fitWithin,
  pageTitle,
  contentTypeFor
} from '../composables/pageTree'
import { MetaRef, pageHooks, usePagesFs } from '../composables/usePagesFs'
import PageDecoration from './PageDecoration.vue'
import SelectionToolbar from './SelectionToolbar.vue'
import FolderChildren from './FolderChildren.vue'
import PageHeader from './PageHeader.vue'
import PublishPanel from './PublishPanel.vue'
import TemplateBar from './TemplateBar.vue'
import LinkSuggest from './LinkSuggest.vue'
import PageBacklinks from './PageBacklinks.vue'
import CommentsPanel from './CommentsPanel.vue'
import UrlPasteMenu from './UrlPasteMenu.vue'
import { previewKind, useFileCardView } from '../composables/fileCardView'
import { useComments } from '../composables/comments'
import BlockMenu from './BlockMenu.vue'
import ShortcutsList from './ShortcutsList.vue'
import { duplicateBlock, moveBlock, toggleHighlight } from '../composables/editorCommands'
import type { PageTemplate } from '../composables/templates'

const props = defineProps<{
  ydoc: Y.Doc | null
  awareness: Awareness | null
  isReadOnly: boolean
  yjsStatus: YjsStatus | null
  resource: Resource
  space: SpaceResource
  isDirty: boolean
  // declared so AppWrapper fetches the file, the Yjs session hydrates from it
  currentContent?: string
  // a prop, not an emit, so we can await the save before leaving the page
  onSave?: () => Promise<void>
}>()

const emit = defineEmits<{
  (e: 'register:onSaveCallback', value: (content: unknown) => Promise<void>): void
}>()

const { $gettext, current: language } = useGettext()
const router = useRouter()
const { showErrorMessage } = useMessages()
const fs = usePagesFs()
const bodyRef = useTemplateRef<HTMLElement>('bodyRef')

const isSpaceHome = computed(() => props.resource.path === `/${INDEX_FILE}`)
function titleFor(r: Resource) {
  if (r.name !== INDEX_FILE) {
    return pageTitle(r.name)
  }
  const folder = dirname(r.path)
  return folder === '/' ? props.space.name : folder.slice(folder.lastIndexOf('/') + 1)
}
const title = ref(titleFor(props.resource))

// @mentions as in the Notes app: suggestions from the people with access, notified on save
let mentions: TextEditorMentionsOptions | undefined
if (useAuthStore().userContextReady) {
  const { getMentionUsers, notifyMentionedUsers, ownMentionLabel, selectMentionUser } =
    useMentionUsers({
      space: toRef(() => props.space),
      resource: toRef(() => props.resource)
    })
  emit('register:onSaveCallback', (content) =>
    notifyMentionedUsers(typeof content === 'string' ? content : undefined)
  )
  mentions = {
    getItems: getMentionUsers,
    onSelect: selectMentionUser,
    highlightLabels: [unref(ownMentionLabel)].filter(Boolean),
    hint: isShareSpaceResource(props.space)
      ? $gettext('This list may be incomplete for privacy reasons')
      : undefined
  }
}

const publishOpen = ref(false)
const toolbarVisible = ref(localStorage.getItem('pages.toolbar') === '1')
function toggleToolbar() {
  toolbarVisible.value = !toolbarVisible.value
  localStorage.setItem('pages.toolbar', toolbarVisible.value ? '1' : '0')
}

const textEditor = useTextEditor({
  ariaLabel: unref(title),
  contentType: contentTypeFor(props.resource.name),
  currentResource: ref(props.resource),
  readonly: () => props.isReadOnly,
  placeholder: $gettext('Just start typing, or type / for blocks'),
  ydoc: props.ydoc ?? undefined,
  awareness: props.awareness ?? undefined,
  yjsStatus: () => props.yjsStatus,
  mentions,
  tableOfContents: true
})

function applyTemplate(t: PageTemplate) {
  unref(textEditor.editor)?.chain().focus().setContent(t.content()).run()
}

function print() {
  const action = textEditor
    .actionGroups()
    .flatMap((g) => g.actions)
    .find((a) => a.id === 'print')
  const editor = unref(textEditor.editor)
  if (action?.toolbarAction && editor) {
    action.toolbarAction(editor)
  }
}

// --- icon and cover ---
const metaRef = ref<MetaRef | null>(null)
const pageMeta = ref<PageMeta>({})
const coverUrl = ref('')
fs.metaRefFor(props.space, props.resource).then(async (r) => {
  metaRef.value = r
  pageMeta.value = await fs.readPageMeta(props.space, r)
})
watch(
  () => pageMeta.value.cover,
  async (cover) => {
    coverUrl.value = cover?.startsWith('file:')
      ? await fs.coverUrl(props.space, cover.slice(5)).catch(() => '')
      : ''
  }
)
const coverStyle = computed(() => {
  const cover = pageMeta.value.cover
  if (cover?.startsWith('color:')) {
    return { background: cover.slice(6) }
  }
  return unref(coverUrl) ? { backgroundImage: `url(${unref(coverUrl)})` } : null
})
async function changeMeta(patch: PageMeta) {
  pageMeta.value = { ...pageMeta.value, ...patch }
  await fs.setPageMeta(props.space, unref(metaRef)!, patch)
}
async function onUploadCover(file: File) {
  try {
    await changeMeta({ cover: `file:${await fs.uploadCover(props.space, file)}` })
  } catch (e) {
    showErrorMessage({ title: $gettext('Cover could not be uploaded'), errors: [e as Error] })
  }
}

// --- rename via title ---
async function rename() {
  const next = unref(title).trim()
  if (!next || next === titleFor(props.resource) || props.isReadOnly || unref(isSpaceHome)) {
    title.value = titleFor(props.resource)
    return
  }
  try {
    if (props.isDirty) {
      await props.onSave?.()
    }
    const path = await fs.renamePage(props.space, props.resource, next)
    await router.replace({
      name: 'pages',
      params: { driveAliasAndItem: props.space.driveAlias + path }
    })
  } catch (e) {
    title.value = titleFor(props.resource)
    showErrorMessage({ title: $gettext('Page could not be renamed'), errors: [e as Error] })
  }
}

// The Yjs room is only written to disk by the clients, so save before switching pages or moving files.
async function flush() {
  if (props.isDirty) {
    await props.onSave?.()
  }
}
pageHooks.flush = flush
const removeGuard = router.beforeEach(async (to, from) => {
  if (to.path !== from.path) {
    await flush()
  }
})
// AppWrapper closes the app on an Escape that reaches the page body; in Pages Escape only
// dismisses menus, leaving happens through the navigation
function keepOpenOnEscape(e: KeyboardEvent) {
  if (e.key === 'Escape' && e.target === document.body) {
    e.preventDefault()
  }
}
document.addEventListener('keydown', keepOpenOnEscape, true)
onBeforeUnmount(() => document.removeEventListener('keydown', keepOpenOnEscape, true))
onBeforeUnmount(() => {
  removeGuard()
  if (pageHooks.flush === flush) {
    pageHooks.flush = async () => {}
  }
})

// --- keyboard, block menu, file drop ---
const suggest = useTemplateRef<InstanceType<typeof LinkSuggest>>('suggest')
const blockMenu = useTemplateRef<InstanceType<typeof BlockMenu>>('blockMenu')
const { dispatchModal } = useModals()
function showShortcuts() {
  dispatchModal({
    title: $gettext('Keyboard shortcuts'),
    customComponent: markRaw(ShortcutsList),
    hideConfirmButton: true
  })
}
function onKeydown(e: KeyboardEvent) {
  const editor = unref(textEditor.editor)
  if (!editor || !(e.target as HTMLElement).closest('.ProseMirror')) {
    return
  }
  const mod = e.metaKey || e.ctrlKey
  const key = e.key.toLowerCase()
  const at = editor.state.selection.from
  const handled =
    suggest.value?.handleKey(e) ||
    (mod && key === '/' && (showShortcuts(), true)) ||
    (mod && e.shiftKey && key === 'h' && toggleHighlight(editor)) ||
    (mod && !e.shiftKey && key === 'd' && (duplicateBlock(editor, at), true)) ||
    (e.altKey && e.shiftKey && key === 'arrowup' && moveBlock(editor, at, -1)) ||
    (e.altKey && e.shiftKey && key === 'arrowdown' && moveBlock(editor, at, 1))
  if (handled) {
    e.preventDefault()
    e.stopPropagation()
  }
}
// the editor's drag handle only drags; a click on it opens the block menu (Loop/Notion style)
function onBodyClick(e: MouseEvent) {
  const anchor = (e.target as HTMLElement).closest<HTMLElement>('.oc-comment')
  if (anchor?.dataset.commentId) {
    openComments(anchor.dataset.commentId)
  }
  const handle = (e.target as HTMLElement).closest('.custom-drag-handle')
  const editor = unref(textEditor.editor)
  if (!handle || !editor || !bodyRef.value) {
    return
  }
  const h = handle.getBoundingClientRect()
  const text = editor.view.dom.getBoundingClientRect()
  const hit = editor.view.posAtCoords({ left: text.left + 40, top: h.top + h.height / 2 })
  if (!hit) {
    return
  }
  const box = bodyRef.value.getBoundingClientRect()
  blockMenu.value?.open(hit.pos, { top: h.bottom - box.top + 4, left: h.left - box.left })
}
const dropActive = ref(false)
function hasOtherFiles(e: DragEvent) {
  return Array.from(e.dataTransfer?.items || []).some(
    (i) => i.kind === 'file' && !i.type.startsWith('image/')
  )
}
function onDragOver(e: DragEvent) {
  if (!props.isReadOnly && hasOtherFiles(e)) {
    e.preventDefault()
    dropActive.value = true
  }
}
// images are embedded by the editor itself; other files are stored next to the page and linked
async function onDrop(e: DragEvent) {
  dropActive.value = false
  const editor = unref(textEditor.editor)
  const files = Array.from(e.dataTransfer?.files || []).filter((f) => !f.type.startsWith('image/'))
  if (!editor || props.isReadOnly || !files.length) {
    return
  }
  e.preventDefault()
  e.stopPropagation()
  const at =
    editor.view.posAtCoords({ left: e.clientX, top: e.clientY })?.pos ?? editor.state.selection.from
  try {
    const created = await fs.uploadFiles(props.space, dirname(props.resource.path), files)
    editor
      .chain()
      .focus()
      .insertContentAt(
        at,
        created.map((r) => ({
          type: 'fileCard',
          attrs: {
            fileId: r.fileId,
            name: r.name,
            href: r.privateLink,
            mimeType: r.mimeType || '',
            size: Number(r.size) || 0,
            display: previewKind(r.mimeType || '', r.name) === 'thumbnail' ? 'card' : 'preview'
          }
        }))
      )
      .run()
  } catch (err) {
    showErrorMessage({ title: $gettext('Files could not be uploaded'), errors: [err as Error] })
  }
}

// --- file cards get inline previews; ?section= links scroll to their heading ---
const pasteMenu = useTemplateRef<InstanceType<typeof UrlPasteMenu>>('pasteMenu')
const fileCardView = useFileCardView(props.space, $gettext, language)
function installNodeViews() {
  const editor = unref(textEditor.editor)
  try {
    editor?.view.setProps({
      nodeViews: {
        ...editor.view.props.nodeViews,
        fileCard: fileCardView(() => unref(textEditor.editor))
      }
    })
  } catch {
    // view not mounted yet, the create event installs it
  }
}
watch(
  () => unref(textEditor.editor),
  (editor) => {
    installNodeViews()
    editor?.on('create', installNodeViews)
  },
  { immediate: true }
)
// the page content arrives via Yjs after mount, so poll briefly for the heading
const hash = new URLSearchParams(window.location.search).get('section')
if (hash) {
  let tries = 0
  const timer = setInterval(() => {
    const el = bodyRef.value?.querySelector(`[data-toc-id="${CSS.escape(hash)}"]`)
    if (el || ++tries > 25) {
      clearInterval(timer)
      el?.scrollIntoView({ block: 'start' })
    }
  }, 200)
}

// --- comments: anchors are `comment` marks in the page, threads are stored next to it ---
const comments = useComments(props.space, props.resource.fileId)
comments.load()
const commentsOpen = ref(false)
const activeComment = ref<string | null>(null)
const draft = ref<{ quote: string; from: number; to: number } | null>(null)
const commentOrder = ref<string[]>([])
const openCount = computed(
  () => Object.values(comments.threads.value).filter((t) => !t.resolved).length
)
function anchors() {
  const editor = unref(textEditor.editor)
  const found: { id: string; from: number; to: number }[] = []
  editor?.state.doc.descendants((node, pos) => {
    node.marks
      .filter((m) => m.type.name === 'comment')
      .forEach((m) => found.push({ id: m.attrs.id, from: pos, to: pos + node.nodeSize }))
  })
  return found
}
function refreshOrder() {
  commentOrder.value = [...new Set(anchors().map((a) => a.id))]
}
watch(
  () => unref(textEditor.editor),
  (editor) => editor?.on('update', refreshOrder),
  { immediate: true }
)
async function guardComments(fn: () => Promise<void>) {
  try {
    await fn()
  } catch (e) {
    showErrorMessage({ title: $gettext('Comment could not be saved'), errors: [e as Error] })
  }
}
function openComments(id: string | null) {
  commentsOpen.value = true
  activeComment.value = id
  refreshOrder()
  comments.load()
}
function closeComments() {
  commentsOpen.value = false
  activeComment.value = null
  draft.value = null
}
function startComment() {
  const editor = unref(textEditor.editor)
  const { from, to, empty } = editor?.state.selection || { empty: true, from: 0, to: 0 }
  if (!editor || empty) {
    return
  }
  draft.value = { quote: editor.state.doc.textBetween(from, to, ' ').slice(0, 300), from, to }
  openComments(null)
}
async function createComment(text: string) {
  const editor = unref(textEditor.editor)
  const d = unref(draft)
  if (!editor || !d) {
    return
  }
  const id = crypto.randomUUID()
  editor.chain().setTextSelection({ from: d.from, to: d.to }).setMark('comment', { id }).run()
  draft.value = null
  activeComment.value = id
  refreshOrder()
  await guardComments(() => comments.start(id, d.quote, text))
}
function selectComment(id: string) {
  activeComment.value = id
  const editor = unref(textEditor.editor)
  const first = anchors().find((a) => a.id === id)
  if (editor && first) {
    editor.chain().setTextSelection(first.from).scrollIntoView().run()
  }
}
async function resolveComment(id: string) {
  const editor = unref(textEditor.editor)
  if (editor) {
    const tr = editor.state.tr
    anchors()
      .filter((a) => a.id === id)
      .forEach((a) => tr.removeMark(a.from, a.to, editor.schema.marks.comment.create({ id })))
    editor.view.dispatch(tr)
  }
  activeComment.value = null
  await guardComments(() => comments.setResolved(id, true))
}
// highlight the anchor of the selected thread
watch(activeComment, (id) => {
  bodyRef.value?.querySelectorAll('.oc-comment').forEach((el) => {
    el.classList.toggle('oc-comment-active', !!id && (el as HTMLElement).dataset.commentId === id)
  })
})

// TODO: pasted images stay embedded in the page (downscaled), move to asset files if pages get too big
async function onPaste(e: ClipboardEvent) {
  const file = Array.from(e.clipboardData?.files || []).find((f) =>
    /^image\/(png|jpeg|webp|bmp|avif)$/.test(f.type)
  )
  const editor = unref(textEditor.editor)
  const text = e.clipboardData?.getData('text/plain')?.trim() || ''
  if (!file && editor && !props.isReadOnly && /^https?:\/\/\S+$/.test(text)) {
    // the editor pastes it as a link; then offer card or embed
    pasteMenu.value?.offer(text, editor.state.selection.from)
    return
  }
  if (!file || !editor || props.isReadOnly) {
    return
  }
  e.preventDefault()
  e.stopPropagation()
  const bitmap = await createImageBitmap(file)
  const { width, height } = fitWithin(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height)
  const src = canvas.toDataURL(file.type === 'image/png' ? 'image/webp' : 'image/jpeg', 0.85)
  editor.chain().focus().setImage({ src, alt: file.name }).run()
}
</script>

<style>
/* node view DOM of file cards is created outside Vue, so these rules can't be scoped */
.pages-file-card {
  margin: 8px 0;
  border: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  border-radius: 12px;
  background: var(--oc-role-surface-container, #f6f8fa);
  overflow: hidden;
}
.pages-file-card-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
}
.pages-file-card-badge {
  flex: none;
  width: 36px;
  height: 36px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  background: var(--oc-role-secondary-container, #dbe8ff);
  color: var(--oc-role-on-secondary-container, #20434f);
}
.pages-file-card-name {
  flex: 1;
  min-width: 0;
  font-weight: 600;
  color: inherit;
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pages-file-card-name:hover {
  text-decoration: underline;
}
.pages-file-card-meta {
  font-size: 0.75rem;
  opacity: 0.75;
}
.pages-file-card-toggle {
  border: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  background: var(--oc-role-surface, #fff);
  color: inherit;
  border-radius: 8px;
  padding: 4px 8px;
  font: inherit;
  font-size: 0.75rem;
  cursor: pointer;
}
.pages-file-card-preview {
  border-top: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  background: var(--oc-role-surface, #fff);
  padding: 8px;
  font-size: 0.875rem;
}
.pages-file-card-preview iframe {
  width: 100%;
  height: 520px;
  border: 0;
}
.pages-file-card-preview img,
.pages-file-card-preview video {
  display: block;
  max-width: 100%;
  max-height: 520px;
  margin: 0 auto;
}
.pages-file-card-preview audio {
  width: 100%;
}
</style>

<style scoped>
.pages-editor {
  height: 100%;
  position: relative;
  display: flex;
  flex-direction: column;
}
/* only the page scrolls; header and the publish panel stay put */
.pages-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
.pages-cover {
  height: 180px;
  background-size: cover;
  background-position: center;
}
.pages-body {
  position: relative;
}
.pages-drop {
  outline: 2px dashed var(--oc-role-primary, #20434f);
  outline-offset: 4px;
  border-radius: 8px;
}
.pages-toolbar {
  position: sticky;
  top: 0;
  z-index: 4;
  background: var(--oc-role-surface, #fff);
  margin-bottom: 8px;
}
/* All sizes on the design system's 4px grid and Tailwind's type scale. Pages are read more than
   written, so the column is narrower (about 70 characters) and the rhythm looser than in Notes. */
.pages-article {
  --pages-column: 720px;
  padding: 64px 32px 128px;
}
.pages-cover + .pages-article {
  padding-top: 40px;
}
.pages-head {
  max-width: var(--pages-column);
  margin: 0 auto;
  padding: 0 16px;
  box-sizing: border-box;
}
.pages-article :deep(.text-editor-provider .text-editor-content .ProseMirror) {
  max-width: var(--pages-column);
  padding: 0 16px;
  font-size: 1rem;
  line-height: 1.7;
}
/* below this width the column reaches the floating table-of-contents button; keep clear of it */
@media (max-width: 1180px) {
  .pages-head,
  .pages-article :deep(.text-editor-provider .text-editor-content .ProseMirror) {
    padding-inline-end: 64px;
  }
}
.pages-article :deep(.text-editor-content .ProseMirror p) {
  margin: 0 0 12px;
}
.pages-article
  :deep(
    .text-editor-content
      .ProseMirror
      :is(.oc-callout, .oc-column, .oc-details-body, li)
      > :last-child
  ) {
  margin-bottom: 0;
}
.pages-article :deep(.text-editor-content .ProseMirror :is(h1, h2, h3, h4)) {
  line-height: 1.3;
  margin: 40px 0 12px;
}
.pages-article :deep(.text-editor-content .ProseMirror > :first-child) {
  margin-top: 0;
}
.pages-article :deep(.text-editor-content .ProseMirror h1) {
  font-size: 1.875rem;
  margin-top: 48px;
}
.pages-article :deep(.text-editor-content .ProseMirror h2) {
  font-size: 1.5rem;
}
.pages-article :deep(.text-editor-content .ProseMirror h3) {
  font-size: 1.25rem;
  margin-top: 32px;
}
.pages-article :deep(.text-editor-content .ProseMirror h4) {
  font-size: 1.125rem;
  margin-top: 24px;
}
/* blocks get room around them, so a page reads as sections instead of one stack */
.pages-article
  :deep(
    .text-editor-content
      .ProseMirror
      > :is(
        .oc-callout,
        .oc-details,
        .oc-columns,
        .oc-file-card,
        .oc-link-card,
        .oc-embed,
        table,
        .tableWrapper,
        pre,
        blockquote,
        img,
        hr
      )
  ) {
  margin-top: 16px;
  margin-bottom: 16px;
}
.pages-article
  :deep(.text-editor-content .ProseMirror :is(.oc-link-card, .oc-file-card, .oc-embed iframe)) {
  border-radius: 12px;
}
.pages-icon {
  font-size: 56px;
  line-height: 1;
  margin: 8px 0 16px;
}
.pages-title {
  width: 100%;
  border: 0;
  outline: none;
  background: transparent;
  font-family: inherit;
  font-size: 2.25rem;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -0.01em;
  color: inherit;
  padding: 0;
  margin-bottom: 32px;
}
.pages-body {
  position: relative;
  min-height: 200px;
}
</style>
