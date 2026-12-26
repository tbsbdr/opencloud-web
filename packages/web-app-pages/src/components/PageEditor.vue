<template>
  <div
    class="pages-editor"
    @keydown.esc.stop
    @paste.capture="input.onPaste"
    @keydown.capture="keys.onKeydown"
  >
    <page-header
      :space="space"
      :resource="resource"
      :title="title"
      :collaborators="textEditor.collaborators.value ?? []"
      :yjs-status="yjsStatus"
      :toolbar-visible="toolbarVisible"
      :comment-count="comments.openCount.value"
      @publish="publishOpen = true"
      @print="print"
      @export="exportPage"
      @ai="onAi"
      @toggle-toolbar="toggleToolbar"
      @shortcuts="showShortcuts"
      @comments="comments.open(null)"
    />
    <publish-panel
      v-if="publishOpen"
      :space="space"
      :resource="resource"
      :title="title"
      @close="publishOpen = false"
    />
    <comments-panel
      v-if="comments.isOpen.value"
      :threads="comments.threads.value"
      :order="comments.order.value"
      :active-id="comments.activeId.value"
      :draft="comments.draft.value"
      :create="comments.create"
      :reply="comments.reply"
      @close="comments.close"
      @cancel="comments.draft.value = null"
      @select="comments.select"
      @resolve="comments.resolve"
    />
    <div class="pages-scroll">
      <div v-if="coverStyle" class="pages-cover" :style="coverStyle" />
      <article class="pages-article pages-prose">
        <div class="pages-head">
          <page-decoration
            v-if="!isReadOnly"
            :meta="meta"
            :has-cover="!!coverStyle"
            @change="changeMeta"
            @upload-cover="uploadCover"
          />
          <div v-if="meta.icon" class="pages-icon" aria-hidden="true">{{ meta.icon }}</div>
          <label class="ext:sr-only" for="pages-title" v-text="$gettext('Page title')" />
          <input
            id="pages-title"
            v-model="title"
            class="pages-title pages-prose-title"
            :readonly="isReadOnly || isSpaceHome"
            :placeholder="$gettext('Untitled')"
            @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
            @blur="rename"
          />
        </div>
        <div
          ref="bodyRef"
          class="pages-body"
          :class="{ 'pages-drop': input.dropActive.value }"
          @click.capture="onBodyClick"
          @dragover="input.onDragOver"
          @dragleave="input.onDragLeave"
          @drop.capture="input.onDrop"
        >
          <TextEditorProvider :editor="textEditor">
            <div v-if="toolbarVisible" class="pages-toolbar"><TextEditorToolbar /></div>
            <TextEditorContent />
            <selection-toolbar
              v-if="!isReadOnly && !toolbarVisible"
              :editor="textEditor.editor.value"
              :container="bodyRef"
              @comment="comments.start"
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
              @comment="comments.start"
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
import { computed, markRaw, ref, toRef, unref, useTemplateRef } from 'vue'
import '../styles/prose.css'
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
  type PageMeta,
  dirname,
  contentTypeFor,
  pageRoute,
  titleOf
} from '../composables/pageTree'
import { usePagesFs } from '../composables/usePagesFs'
import { usePageGuards } from '../composables/pageGuards'
import { useSectionScroll } from '../composables/sectionScroll'
import { usePageKeys } from '../composables/pageKeys'
import { download, usePageFormats } from '../composables/pageFormats'
import { usePageAi } from '../composables/pageAi'
import { usePageMeta } from '../composables/pageMeta'
import { usePageComments } from '../composables/pageComments'
import { usePageInput } from '../composables/pageInput'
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
import { useFileCardView } from '../composables/fileCardView'
import BlockMenu from './BlockMenu.vue'
import ShortcutsList from './ShortcutsList.vue'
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
  return titleOf(r.path, props.space.name)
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
  toolbarVisible.value = !unref(toolbarVisible)
  localStorage.setItem('pages.toolbar', unref(toolbarVisible) ? '1' : '0')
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
const editorRef = toRef(() => unref(textEditor.editor))

function applyTemplate(t: PageTemplate) {
  unref(textEditor.editor)?.chain().focus().setContent(t.content()).run()
}

const pageAi = usePageAi(editorRef)
function onAi(action: 'summarize' | 'continue' | 'settings') {
  return action === 'settings' ? pageAi.openSettings() : pageAi.onPage(action)
}
const formats = usePageFormats()
async function exportPage(format: 'markdown' | 'docx') {
  const doc = unref(textEditor.editor)?.getJSON()
  if (!doc) {
    return
  }
  const name = unref(title) || $gettext('Untitled')
  try {
    if (format === 'markdown') {
      download(new Blob([formats.toMarkdown(name, doc)], { type: 'text/markdown' }), `${name}.md`)
    } else {
      download(await formats.toDocx(name, doc), `${name}.docx`)
    }
  } catch (e) {
    showErrorMessage({ title: $gettext('Page could not be exported'), errors: [e as Error] })
  }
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
const { meta, coverStyle, change, uploadCover: upload } = usePageMeta(props.space, props.resource)
async function changeMeta(patch: PageMeta) {
  try {
    await change(patch)
  } catch (e) {
    showErrorMessage({ title: $gettext('Page could not be changed'), errors: [e as Error] })
  }
}
async function uploadCover(file: File) {
  try {
    await upload(file)
  } catch (e) {
    showErrorMessage({ title: $gettext('Cover could not be uploaded'), errors: [e as Error] })
  }
}

async function flush() {
  if (props.isDirty) {
    await props.onSave?.()
  }
}
usePageGuards(flush)

// --- rename via title ---
async function rename() {
  const next = unref(title).trim()
  if (!next || next === titleFor(props.resource) || props.isReadOnly || unref(isSpaceHome)) {
    title.value = titleFor(props.resource)
    return
  }
  try {
    await flush()
    const path = await fs.renamePage(props.space, props.resource, next)
    await router.replace(pageRoute(props.space.driveAlias, path))
  } catch (e) {
    title.value = titleFor(props.resource)
    showErrorMessage({ title: $gettext('Page could not be renamed'), errors: [e as Error] })
  }
}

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
const keys = usePageKeys({
  editor: editorRef,
  body: bodyRef,
  suggest: () => unref(suggest),
  blockMenu: () => unref(blockMenu),
  showShortcuts
})
function onBodyClick(e: MouseEvent) {
  comments.onClick(e)
  keys.onHandleClick(e)
}

// --- file cards get inline previews; ?section= links scroll to their heading ---
const pasteMenu = useTemplateRef<InstanceType<typeof UrlPasteMenu>>('pasteMenu')
useFileCardView(props.space, $gettext, language, editorRef)
useSectionScroll(bodyRef)

// --- comments, dropped files, pasted images and links ---
const comments = usePageComments({
  editor: editorRef,
  space: props.space,
  fileId: props.resource.fileId,
  body: bodyRef,
  onError: (e) =>
    showErrorMessage({ title: $gettext('Comment could not be saved'), errors: [e as Error] })
})
const input = usePageInput({
  editor: editorRef,
  space: props.space,
  resource: props.resource,
  isReadOnly: () => props.isReadOnly,
  offerUrl: (url, at) => unref(pasteMenu)?.offer(url, at),
  onError: (e) =>
    showErrorMessage({ title: $gettext('Files could not be uploaded'), errors: [e as Error] })
})
</script>

<style scoped>
.pages-editor {
  height: 100%;
  position: relative;
  display: flex;
  flex-direction: column;
}
/* only the page scrolls; header and panels stay put */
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
/* typography comes from styles/prose.css; here only the column. ~70 characters per line */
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
}
/* below this width the column reaches the floating table-of-contents button; keep clear of it */
@media (max-width: 1180px) {
  .pages-head,
  .pages-article :deep(.text-editor-provider .text-editor-content .ProseMirror) {
    padding-inline-end: 64px;
  }
}
.pages-body {
  position: relative;
  min-height: 200px;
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
  color: inherit;
  padding: 0;
  margin-bottom: 32px;
}
</style>
