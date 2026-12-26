<template>
  <header class="pages-header">
    <div ref="crumbBox" class="ext:min-w-0 ext:flex-1">
      <oc-breadcrumb :items="crumbs" :max-width="crumbWidth" />
    </div>
    <yjs-status-indicator :status="yjsStatus" />
    <yjs-collaborators v-if="collaborators.length" :users="collaborators" />
    <oc-button
      v-oc-tooltip="$gettext('Comments')"
      appearance="raw"
      size="small"
      :aria-label="$gettext('Comments (%{count} open)', { count: String(commentCount) })"
      @click="emit('comments')"
    >
      <oc-icon name="chat-3" fill-type="line" size="small" />
      <span v-if="commentCount" v-text="commentCount" />
    </oc-button>
    <menu-button :items="shareItems" variant="primary">
      <template #trigger>
        <oc-icon name="user-add" fill-type="line" size="small" />
        {{ $gettext('Share') }}
        <oc-icon name="arrow-down-s" size="small" />
      </template>
    </menu-button>
    <menu-button :items="moreItems" :aria-label="$gettext('More actions')">
      <template #trigger><oc-icon name="more-2" size="small" /></template>
    </menu-button>
  </header>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  YjsCollaborators,
  YjsStatusIndicator,
  useSideBar,
  type YjsCollaborator,
  type YjsStatus
} from '@opencloud-eu/web-pkg'
import { INDEX_FILE, dirname, pageRoute } from '../composables/pageTree'
import type { MenuItem } from '../types'
import MenuButton from './MenuButton.vue'
import { useCopyLink } from '../composables/clipboard'

const props = defineProps<{
  space: SpaceResource
  resource: Resource
  title: string
  collaborators: YjsCollaborator[]
  yjsStatus: YjsStatus | null
  toolbarVisible: boolean
  commentCount: number
}>()
const emit = defineEmits<{
  (e: 'publish'): void
  (e: 'print'): void
  (e: 'export', format: 'markdown' | 'docx'): void
  (e: 'ai', action: 'summarize' | 'continue' | 'settings'): void
  (e: 'toggle-toolbar'): void
  (e: 'shortcuts'): void
  (e: 'comments'): void
}>()

const { $gettext } = useGettext()

// OcBreadcrumb truncates against a width it is given (its -1 "no limit" still truncates)
const crumbBox = useTemplateRef<HTMLElement>('crumbBox')
const crumbWidth = ref(0)
const resize = new ResizeObserver(([e]) => (crumbWidth.value = Math.floor(e.contentRect.width)))
onMounted(() => unref(crumbBox) && resize.observe(unref(crumbBox)))
onBeforeUnmount(() => resize.disconnect())
const sideBar = useSideBar()

// OcBreadcrumb items
type BreadcrumbItem = { text: string; to?: ReturnType<typeof pageRoute> }
const crumbs = computed<BreadcrumbItem[]>(() => {
  // a folder page stands for its folder, so the folder itself is not a crumb
  const own =
    props.resource.name === INDEX_FILE ? dirname(props.resource.path) : props.resource.path
  const parts = dirname(own).split('/').filter(Boolean)
  const items: BreadcrumbItem[] = [{ text: props.space.name, to: linkTo('/') }]
  parts.forEach((p, i) =>
    items.push({ text: p, to: linkTo('/' + parts.slice(0, i + 1).join('/')) })
  )
  return own === '/' || own === `/${INDEX_FILE}`
    ? [{ text: props.space.name }]
    : [...items, { text: props.title }]
})

function linkTo(path: string) {
  return pageRoute(props.space.driveAlias, path)
}

const copyLink = useCopyLink()

const shareItems = computed<MenuItem[]>(() => [
  {
    label: $gettext('Invite people …'),
    icon: 'user-add',
    run: () => sideBar.openSideBarPanel('sharing')
  },
  {
    label: $gettext('Copy link'),
    icon: 'link',
    run: () => copyLink(props.resource.privateLink)
  },
  {
    label: $gettext('Publish as website …'),
    icon: 'global',
    run: () => emit('publish')
  }
])
const moreItems = computed<MenuItem[]>(() => [
  {
    label: props.toolbarVisible ? $gettext('Hide toolbar') : $gettext('Show toolbar'),
    icon: 'layout-top',
    run: () => emit('toggle-toolbar')
  },
  { label: $gettext('Versions'), icon: 'history', run: () => sideBar.openSideBarPanel('versions') },
  { label: $gettext('Details'), icon: 'information', run: () => sideBar.openSideBar() },
  {
    section: $gettext('Export'),
    label: $gettext('Print / PDF'),
    icon: 'printer',
    run: () => emit('print')
  },
  { label: $gettext('Markdown'), icon: 'markdown', run: () => emit('export', 'markdown') },
  { label: $gettext('Word'), icon: 'file-word', run: () => emit('export', 'docx') },
  {
    section: $gettext('AI'),
    label: $gettext('Summarize page'),
    icon: 'file-list-3',
    run: () => emit('ai', 'summarize')
  },
  { label: $gettext('Continue writing'), icon: 'edit-2', run: () => emit('ai', 'continue') },
  { label: $gettext('AI settings …'), icon: 'settings-3', run: () => emit('ai', 'settings') },
  { label: $gettext('Keyboard shortcuts'), icon: 'keyboard', run: () => emit('shortcuts') }
])
</script>

<style scoped>
.pages-header {
  position: relative;
  z-index: 6;
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  min-height: 52px;
  box-sizing: border-box;
}
</style>
