<template>
  <div
    ref="pagesView"
    class="files-pages relative flex min-h-0 flex-col px-4"
    data-custom-key-bindings-disabled="true"
  >
    <app-loading-spinner v-if="!page && isLoading" />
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
    >
      <page-title
        v-if="isTextPage"
        :key="titleResource.id"
        class="pages-column mb-6"
        :space="space"
        :resource="titleResource"
        :save="save"
        @leave="app?.editor?.focus()"
      />
      <embedded-app
        ref="app"
        :key="`${page.id}:${editorAction.name}`"
        :location="editorLocation"
        :is-inline="isTextPage"
        :class="isTextPage ? 'h-auto!' : 'min-h-0 flex-1'"
        @file-changed="openFile"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, unref, useTemplateRef, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  AppLoadingSpinner,
  EmbeddedApp,
  NoContentMessage,
  useFileActions,
  useHideAppHeaderOnScroll,
  useResourcesStore,
  useRouter
} from '@opencloud-eu/web-pkg'
import PageTitle from './PageTitle.vue'
import { useCurrentPage } from '../composables/useCurrentPage'
import { useOpenPage } from '../composables/useOpenPage'
import { isIndexFile, isTextPageName, pageIdQueryName } from '../helpers/pages'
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
const { showHeader } = useHideAppHeaderOnScroll(useTemplateRef<HTMLElement>('pagesView'))

const { pageId, page } = useCurrentPage({
  resources: () => resources,
  isLoading: () => isLoading
})
watch(() => unref(page)?.id, showHeader)

const app = useTemplateRef<InstanceType<typeof EmbeddedApp>>('app')
const actionOptions = computed(() => ({ space, resources: [unref(page)] }))
const editorAction = computed(() =>
  unref(page)
    ? getAllOpenWithActions(unref(actionOptions)).find(
        ({ name, route }) => name.startsWith('editor-') && !!route
      )
    : undefined
)
// office apps are for reading here, a page can't do what they do
const editorLocation = computed(() => {
  const { name, route } = unref(editorAction)
  const location = route(unref(actionOptions))
  return name.startsWith('editor-external-') && typeof location === 'object'
    ? { ...location, query: { ...location.query, view_mode: 'read' } }
    : location
})
const isTextPage = computed(() => !!unref(page) && isTextPageName(unref(page).name))

const resourcesStore = useResourcesStore()
// the page of a folder is named through its folder
const titleResource = computed(() =>
  isIndexFile(unref(page)) ? (resourcesStore.currentFolder ?? unref(page)) : unref(page)
)
async function save() {
  return (await unref(app)?.confirmClose()) ?? true
}

const message = computed(() => {
  if (unref(page)) {
    return unref(editorAction) ? '' : $gettext('There is no app that can show this file')
  }
  return unref(pageId)
    ? $gettext('This page does not exist anymore')
    : $gettext('This folder has no page of its own')
})

function openFile(fileId: string) {
  return router.push({
    query: { ...unref(router.currentRoute).query, [pageIdQueryName]: fileId }
  })
}

watch(
  [page, app],
  () => {
    openPage.value = unref(page) ? { file: unref(page), app: unref(app) } : null
  },
  { immediate: true, flush: 'post' }
)
onBeforeUnmount(() => {
  // the view can also go without asking, e.g. when it gets switched in another tab
  unref(app)?.confirmClose()
  openPage.value = null
})
</script>
