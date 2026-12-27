<template>
  <ul class="m-0 list-none p-0">
    <li v-for="entry in pages" :key="entry.path">
      <website-link :path="entry.path" :is-active="entry.path === currentPath">
        <span v-if="meta.pages[entry.fileId]?.icon" aria-hidden="true">
          {{ meta.pages[entry.fileId].icon }}
        </span>
        {{ getWebsitePageName(entry) }}
      </website-link>
      <website-nav
        v-if="entry.isFolder && isPathAtOrBelow(currentPath, entry.path)"
        class="ps-4"
        :folder="entry.path"
        :current-path="currentPath"
        :load-folder="loadFolder"
      />
    </li>
  </ul>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import WebsiteLink from './WebsiteLink.vue'
import type { WebsiteFolder } from '../../composables/useWebsite'
import { isPathAtOrBelow } from '../../helpers/path'
import { getWebsitePageName, WebsiteEntry } from '../../helpers/website'

const { folder, currentPath, loadFolder } = defineProps<{
  folder: string
  currentPath: string
  loadFolder: (folder: string) => Promise<WebsiteFolder>
}>()

const pages = shallowRef<WebsiteEntry[]>([])
const meta = shallowRef<WebsiteFolder['meta']>({ order: [], pages: {} })
loadFolder(folder).then((loaded) => {
  pages.value = loaded.pages
  meta.value = loaded.meta
})
</script>
