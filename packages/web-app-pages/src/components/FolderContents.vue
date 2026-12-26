<template>
  <section :aria-labelledby="headingId">
    <div class="border-t border-role-outline-variant pt-4">
      <div class="mb-2 flex items-center justify-between">
        <h2
          :id="headingId"
          class="m-0 text-sm font-semibold text-role-on-surface-variant"
          v-text="$gettext('In this folder')"
        />
        <div v-if="items.length" class="flex gap-1" role="group" :aria-label="$gettext('View')">
          <oc-button
            v-for="{ name, icon, label } in views"
            :key="name"
            v-oc-tooltip="label"
            appearance="raw"
            size="small"
            class="p-1"
            :class="[`pages-contents-${name}`, { 'bg-role-secondary-container': view === name }]"
            :aria-label="label"
            :aria-pressed="view === name"
            @click="storedView = name"
          >
            <oc-icon :name="icon" fill-type="line" size="small" />
          </oc-button>
        </div>
      </div>
      <p v-if="!items.length" class="text-sm" v-text="$gettext('This folder is empty.')" />
      <component
        :is="views[view].component"
        v-else
        :space="space"
        :items="shownItems"
        :meta="meta"
        v-bind="view === 'board' ? { folder } : {}"
      />
      <div class="mt-3 flex flex-wrap gap-4">
        <oc-button
          v-if="canAdd"
          appearance="raw"
          size="small"
          class="pages-contents-add"
          @click="addSubpage(space, folder)"
        >
          <oc-icon name="add" fill-type="line" size="small" />
          <span v-text="$gettext('New subpage')" />
        </oc-button>
        <oc-button
          v-if="shownItems.length < items.length"
          appearance="raw"
          size="small"
          class="pages-contents-more"
          @click="limit += pageSize"
        >
          <span v-text="$gettext('Show more')" />
        </oc-button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, unref, useId, watch } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { useGettext } from 'vue3-gettext'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useUserStore } from '@opencloud-eu/web-pkg'
import FolderBoard from './FolderBoard.vue'
import FolderCards from './FolderCards.vue'
import FolderGallery from './FolderGallery.vue'
import FolderTable from './FolderTable.vue'
import { useFolderMeta } from '../composables/useFolderMeta'
import { useSubpages } from '../composables/useSubpages'
import { sortPages } from '../helpers/folderMeta'
import { isListedInFolder } from '../helpers/pages'

/** a folder can have thousands of files, the text above should stay fast */
const pageSize = 60

const { space, folder, resources } = defineProps<{
  space: SpaceResource
  folder: Resource
  /** the contents of the folder */
  resources: Resource[]
}>()

const { $gettext } = useGettext()
const userStore = useUserStore()
const { getMeta, loadMeta } = useFolderMeta()
const { addSubpage } = useSubpages()
const headingId = useId()

const views = {
  cards: { name: 'cards', icon: 'layout-grid', label: $gettext('Cards'), component: FolderCards },
  table: { name: 'table', icon: 'table', label: $gettext('Table'), component: FolderTable },
  gallery: {
    name: 'gallery',
    icon: 'gallery',
    label: $gettext('Gallery'),
    component: FolderGallery
  },
  board: { name: 'board', icon: 'layout-column', label: $gettext('Board'), component: FolderBoard }
}
type ViewName = keyof typeof views
const storedView = useLocalStorage<string>('oc_pagesFolderContentsView', 'cards')
const view = computed(() =>
  Object.hasOwn(views, unref(storedView)) ? (unref(storedView) as ViewName) : 'cards'
)

watch([() => space.id, () => folder.path], () => loadMeta(space, folder.path), { immediate: true })
const meta = computed(() => getMeta(space.id, folder.path))

const items = computed(() => sortPages(resources.filter(isListedInFolder), unref(meta).order))
const limit = ref(pageSize)
const shownItems = computed(() => unref(items).slice(0, unref(limit)))

const canAdd = computed(() => folder.canUpload?.({ user: userStore.user }) === true)
</script>
