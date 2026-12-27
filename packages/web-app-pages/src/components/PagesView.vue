<template>
  <div
    ref="pagesView"
    class="files-pages relative flex min-h-0 flex-col px-4"
    data-custom-key-bindings-disabled="true"
  >
    <!-- the app bar is gone then -->
    <page-controls
      v-if="isFocusMode"
      class="absolute inset-e-4 top-3 z-10 rounded-lg bg-role-surface"
    />
    <app-loading-spinner v-if="!page && !draftFolder && isLoading" />
    <no-content-message
      v-else-if="message"
      id="files-page-message"
      img-src="images/illustrations/folder.svg"
    >
      <template #message>
        <span v-text="message" />
      </template>
    </no-content-message>
    <!-- the app of the file, so every format that opens somewhere also opens here -->
    <div
      v-else
      class="min-h-0 flex-1"
      :class="isTextPage ? 'pages-prose overflow-auto pt-8 pb-24' : 'flex flex-col'"
      @dragover="onDragOver"
      @drop="onDrop"
      @click="comments.onTextClick"
    >
      <page-decoration
        v-if="isTextPage"
        class="pages-column"
        :space="space"
        :resource="titleResource"
        :text-editor="openEditor"
      >
        <place-picker
          v-if="page && canMove(page)"
          :key="page.id"
          :space="space"
          :page="page"
          :save="save"
        />
      </page-decoration>
      <page-title
        v-if="isTextPage"
        :key="`title:${titleResource.id}`"
        class="pages-column mb-6"
        :space="space"
        :resource="titleResource"
        :save="save"
        @leave="draft ? draft.focus() : app?.editor?.focus()"
      />
      <folder-draft
        v-if="draftFolder"
        ref="draft"
        :key="`draft:${draftFolder.id}`"
        :space="space"
        :folder="resourcesStore.currentFolder ?? draftFolder"
        :page="page"
        :app-editor="app?.editor"
        @done="finishDraft"
      />
      <read-only-bar
        v-if="isOfficeFile"
        :space="space"
        :page="page"
        :editor-action="editorAction"
      />
      <embedded-app
        v-if="page && editorAction"
        v-show="!draftFolder"
        ref="app"
        :key="`${page.id}:${editorAction.name}:${reloadCount}`"
        :location="editorLocation"
        :is-inline="isTextPage"
        :label="getPageTitle(space, titleResource)"
        :class="isTextPage ? 'h-auto!' : 'min-h-0 flex-1'"
        @file-changed="openFile"
      />
      <template-picker
        v-if="isTextPage && openEditor"
        :key="`templates:${titleResource.id}`"
        class="pages-column mt-6"
        :editor="openEditor"
      />
      <folder-contents
        v-if="isFolderPage && contents && !isFocusMode"
        :key="`contents:${contents.folder.id}`"
        class="pages-column mt-10"
        :space="space"
        :folder="contents.folder"
        :resources="contents.resources"
      />
      <page-backlinks
        v-if="isTextPage && !isFocusMode"
        class="pages-column mt-10"
        :target-ids="linkTargetIds"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, unref, useTemplateRef, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import { uniq } from 'lodash-es'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  AppLoadingSpinner,
  EmbeddedApp,
  NoContentMessage,
  useFileActions,
  useHideAppHeaderOnScroll,
  useResourcesStore,
  useRouter,
  useUserStore
} from '@opencloud-eu/web-pkg'
import FolderContents from './FolderContents.vue'
import FolderDraft from './FolderDraft.vue'
import PageBacklinks from './PageBacklinks.vue'
import PageControls from './PageControls.vue'
import PageDecoration from './PageDecoration.vue'
import PageTitle from './PageTitle.vue'
import PlacePicker from './PlacePicker.vue'
import ReadOnlyBar from './ReadOnlyBar.vue'
import TemplatePicker from './TemplatePicker.vue'
import { useAutoOrganize } from '../composables/useAutoOrganize'
import { useCurrentPage } from '../composables/useCurrentPage'
import { useFileDrop } from '../composables/useFileDrop'
import { useHoldPage } from '../composables/useHoldPage'
import { useMovePage } from '../composables/useMovePage'
import { useOpenPage } from '../composables/useOpenPage'
import { usePageComments } from '../composables/usePageComments'
import { useSectionLinks } from '../composables/useSectionLinks'
import { useTextAi } from '../composables/useTextAi'
import { useWritingFocus } from '../composables/useWritingFocus'
import {
  getPageTitle,
  isIndexFile,
  isTextPageName,
  pageIdQueryName,
  sectionQueryName
} from '../helpers/pages'
import '../styles/prose.css'

const { resources, space, isLoading } = defineProps<{
  /** the contents of the folder */
  resources: Resource[]
  space: SpaceResource
  isLoading: boolean
}>()

const { $gettext } = useGettext()
const router = useRouter()
const { getAllOpenWithActions } = useFileActions()
const { openPage } = useOpenPage()
const { canMove } = useMovePage()
const { showHeader } = useHideAppHeaderOnScroll(useTemplateRef<HTMLElement>('pagesView'))

const { pageId, page } = useCurrentPage({
  resources: () => resources,
  isLoading: () => isLoading
})
useHoldPage(pageId)
watch(() => unref(page)?.id, showHeader)
const { leavePage } = useAutoOrganize(pageId)

const resourcesStore = useResourcesStore()
const userStore = useUserStore()
const app = useTemplateRef<InstanceType<typeof EmbeddedApp>>('app')

// a folder without a page is one the user can start writing right away
const draft = useTemplateRef<InstanceType<typeof FolderDraft>>('draft')
const draftFolder = shallowRef<Resource | null>(null)
const reloadCount = ref(0)
// what the user writes in right now
const openEditor = computed(() =>
  unref(draftFolder) ? unref(draft)?.textEditor : unref(app)?.editor
)
const { isFocusMode } = useWritingFocus(() => unref(openEditor))
const { onDragOver, onDrop } = useFileDrop({
  space: () => space,
  folder: () => resourcesStore.currentFolder ?? unref(draftFolder),
  textEditor: () => unref(openEditor)
})
// the sidebar has them for the keyboard
const comments = usePageComments({
  space: () => space,
  file: () => unref(page),
  textEditor: () => unref(app)?.editor
})
const sectionLinks = useSectionLinks({
  file: () => unref(page),
  textEditor: () => unref(app)?.editor
})
const ai = useTextAi({
  resource: () => unref(page) ?? unref(draftFolder),
  textEditor: () => unref(openEditor)
})
watch(
  [openEditor, () => [...unref(ai.actions), ...comments.actions, ...unref(sectionLinks.actions)]],
  ([textEditor, actions]) => {
    if (textEditor?.state.viewActions) {
      textEditor.state.viewActions.value = actions
    }
  },
  { immediate: true }
)
watch(
  [page, pageId, () => isLoading, () => resourcesStore.currentFolder],
  () => {
    const { currentFolder } = resourcesStore
    const isOtherFolder = currentFolder && currentFolder.id !== unref(draftFolder)?.id
    if (unref(pageId) || isOtherFolder) {
      draftFolder.value = null
    }
    // stays when the page appears, until the app of the page took over
    const hasPage = isLoading || !!unref(page) || !!unref(pageId)
    if (!hasPage && !unref(draftFolder) && currentFolder?.canUpload?.({ user: userStore.user })) {
      draftFolder.value = currentFolder
      // the app of the page before selected its file, the sidebar would still show that one
      resourcesStore.resetSelection()
    }
  },
  { immediate: true }
)
function finishDraft({ reload }: { reload: boolean }) {
  draftFolder.value = null
  if (reload) {
    reloadCount.value++
  }
}

const actionOptions = computed(() => ({ space, resources: [unref(page)] }))
const editorAction = computed(() =>
  unref(page)
    ? getAllOpenWithActions(unref(actionOptions)).find(
        ({ name, route }) => name.startsWith('editor-') && !!route
      )
    : undefined
)
// office apps are for reading here, a page can't do what they do
const isOfficeFile = computed(() => !!unref(editorAction)?.name.startsWith('editor-external-'))
const editorLocation = computed(() => {
  const location = unref(editorAction).route(unref(actionOptions))
  return unref(isOfficeFile) && typeof location === 'object'
    ? { ...location, query: { ...location.query, view_mode: 'read' } }
    : location
})
// a folder has a page of its own, even if nobody wrote it yet
const isFolderPage = computed(() => {
  if (unref(page)) {
    return isIndexFile(unref(page))
  }
  return !!unref(draftFolder) || (!unref(pageId) && !isLoading && !!resourcesStore.currentFolder)
})
const isTextPage = computed(
  () => unref(isFolderPage) || (!!unref(page) && isTextPageName(unref(page).name))
)

// stays while the folder gets loaded again, which empties the resources for a moment
const contents = shallowRef<{ folder: Resource; resources: Resource[] } | null>(null)
watch(
  [() => resources, () => resourcesStore.currentFolder, () => isLoading],
  ([newResources, folder, loading]) => {
    if (!loading) {
      contents.value = folder ? { folder, resources: newResources } : null
    }
  },
  { immediate: true }
)

// the page of a folder is named through its folder
const titleResource = computed(() =>
  unref(isFolderPage)
    ? (resourcesStore.currentFolder ?? unref(draftFolder) ?? unref(page))
    : unref(page)
)
// a link to a folder leads to its page as well
const linkTargetIds = computed(() =>
  uniq([unref(page)?.fileId, unref(titleResource)?.fileId].filter(Boolean))
)

async function save() {
  if (unref(draft) && !(await unref(draft).save())) {
    return false
  }
  return (await unref(app)?.confirmClose()) ?? true
}

const message = computed(() => {
  if (unref(page)) {
    return unref(editorAction) ? '' : $gettext('There is no app that can show this file')
  }
  if (unref(isFolderPage)) {
    return ''
  }
  return unref(pageId)
    ? $gettext('This page does not exist anymore')
    : $gettext('This folder has no page of its own')
})

function openFile(fileId: string) {
  return router.push({
    query: {
      ...unref(router.currentRoute).query,
      [pageIdQueryName]: fileId,
      // the section belongs to the page before
      [sectionQueryName]: undefined
    }
  })
}

watch(
  [page, app, draftFolder],
  () => {
    const isOpen = !!unref(page) || !!unref(draftFolder)
    openPage.value = isOpen ? { file: unref(page), app: unref(app), comments, ai, save } : null
  },
  { immediate: true, flush: 'post' }
)
onBeforeUnmount(() => {
  // the view can also go without asking, e.g. when it gets switched in another tab
  leavePage(save())
  openPage.value = null
})
</script>
