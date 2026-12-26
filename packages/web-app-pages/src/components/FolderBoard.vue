<template>
  <div class="ext:flex ext:gap-4 ext:overflow-x-auto ext:pb-2">
    <section
      v-for="col in columns"
      :key="col.id"
      class="ext:w-64 ext:shrink-0 ext:rounded-xl ext:bg-role-surface-container ext:p-2"
      :class="{ 'ext:outline-2 ext:outline-role-secondary': dropOn === col.id }"
      :aria-label="col.title"
      @dragover.prevent="dropOn = col.id"
      @dragleave="dropOn = null"
      @drop.prevent="onDrop(col)"
    >
      <h3 class="ext:m-0 ext:mb-2 ext:flex ext:gap-2 ext:px-1 ext:text-sm ext:font-semibold">
        <span class="ext:truncate">{{ col.title }}</span>
        <span class="ext:text-role-on-surface-variant">{{ col.items.length }}</span>
      </h3>
      <ul class="ext:m-0 ext:flex ext:min-h-12 ext:list-none ext:flex-col ext:gap-2 ext:p-0">
        <li
          v-for="item in col.items"
          :key="item.fileId"
          draggable="true"
          class="ext:flex ext:items-center ext:gap-1 ext:rounded-lg ext:border ext:border-role-outline-variant ext:bg-role-surface ext:p-2 ext:text-sm"
          @dragstart="dragged = item"
          @dragend="dragged = null"
        >
          <router-link
            v-if="isPage(item)"
            :to="pageRoute(space.driveAlias, item.path)"
            class="ext:flex ext:min-w-0 ext:flex-1 ext:items-center ext:gap-2 ext:text-role-on-surface ext:no-underline"
          >
            <span v-if="col.meta.pages[item.fileId]?.icon" aria-hidden="true">{{
              col.meta.pages[item.fileId].icon
            }}</span>
            <oc-icon v-else name="file-text" fill-type="line" size="small" />
            <span class="ext:truncate">{{ pageTitle(item.name) }}</span>
          </router-link>
          <span v-else class="ext:flex ext:min-w-0 ext:flex-1 ext:items-center ext:gap-2">
            <resource-icon :resource="item" size="small" />
            <span class="ext:truncate">{{ item.name }}</span>
          </span>
          <menu-button
            v-if="columns.length > 1"
            :items="moveItems(item, col)"
            :aria-label="$gettext('Move »%{name}«', { name: item.name })"
          >
            <template #trigger><oc-icon name="more-2" size="small" /></template>
          </menu-button>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref, unref, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { ResourceIcon, useMessages } from '@opencloud-eu/web-pkg'
import { type FolderMeta, pageRoute, pageTitle } from '../composables/pageTree'
import { isPage, usePagesFs } from '../composables/usePagesFs'
import type { MenuItem } from '../types'
import MenuButton from './MenuButton.vue'

// "Folder as board": its subfolders are the columns, moving a card moves the page into that folder
interface Column {
  id: string
  title: string
  folder: Resource
  items: Resource[]
  meta: FolderMeta
}
const props = defineProps<{
  space: SpaceResource
  folder: Resource
  items: Resource[]
  meta: FolderMeta
}>()
const { $gettext } = useGettext()
const { showErrorMessage } = useMessages()
const fs = usePagesFs()
const columns = ref<Column[]>([])
const dragged = ref<Resource | null>(null)
const dropOn = ref<string | null>(null)

watch(
  () => [props.items, props.meta] as const,
  async (_, __, onCleanup) => {
    let stale = false
    onCleanup(() => (stale = true))
    const subfolders = props.items.filter((r) => r.isFolder)
    try {
      const lists = await Promise.all(subfolders.map((f) => fs.listFolder(props.space, f.path)))
      if (stale) {
        return
      }
      columns.value = [
        {
          id: props.folder.fileId,
          title: $gettext('In this folder'),
          folder: props.folder,
          items: props.items.filter((r) => !r.isFolder),
          meta: props.meta
        },
        ...subfolders.map((f, i) => ({
          id: f.fileId,
          title: f.name,
          folder: f,
          items: lists[i].items.filter((r) => !r.isFolder),
          meta: lists[i].meta
        }))
      ]
    } catch (e) {
      showErrorMessage({ title: $gettext('Board could not be loaded'), errors: [e as Error] })
    }
  },
  { immediate: true }
)

async function move(item: Resource, to: Column) {
  try {
    // the parent listing reloads on treeVersion, which rebuilds the columns
    await fs.moveNode(props.space, item, to.folder, 'inside')
  } catch (e) {
    showErrorMessage({ title: $gettext('Page could not be moved'), errors: [e as Error] })
  }
}
function moveItems(item: Resource, from: Column): MenuItem[] {
  return unref(columns)
    .filter((c) => c.id !== from.id)
    .map((c, i) => ({
      section: i === 0 ? $gettext('Move to') : undefined,
      label: c.title,
      icon: 'folder',
      run: () => move(item, c)
    }))
}
function onDrop(col: Column) {
  const item = unref(dragged)
  dropOn.value = null
  if (item && !col.items.some((r) => r.fileId === item.fileId)) {
    move(item, col)
  }
}
</script>
