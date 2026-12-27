<template>
  <ul class="m-0 list-none p-0">
    <li v-for="entry in pages" :key="entry.path">
      <website-link :path="entry.path" :is-active="entry.path === currentPath">
        <span v-if="icons[entry.path]" aria-hidden="true">{{ icons[entry.path] }}</span>
        {{ getWebsitePageName(entry) }}
      </website-link>
      <website-nav
        v-if="entry.isFolder && isPathAtOrBelow(currentPath, entry.path)"
        class="ps-4"
        :folder="entry.path"
        :current-path="currentPath"
        :load-folder="loadFolder"
        :load-icon="loadIcon"
      />
    </li>
  </ul>
</template>

<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import WebsiteLink from './WebsiteLink.vue'
import { isPathAtOrBelow } from '../../helpers/path'
import { getWebsitePageName, type WebsiteEntry } from '../../helpers/website'

const { folder, currentPath, loadFolder, loadIcon } = defineProps<{
  folder: string
  currentPath: string
  loadFolder: (folder: string) => Promise<WebsiteEntry[]>
  loadIcon: (entry: WebsiteEntry) => Promise<string | undefined>
}>()

const pages = shallowRef<WebsiteEntry[]>([])
/** by path */
const icons = ref<Record<string, string>>({})
loadFolder(folder).then((entries) => {
  pages.value = entries
  entries.forEach(async (entry) => {
    icons.value[entry.path] = await loadIcon(entry)
  })
})
</script>
