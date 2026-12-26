<template>
  <ul class="site-nav">
    <li v-for="item in items" :key="item.path">
      <router-link
        :to="{
          name: 'pages-site',
          params: { token, item: item.path.slice(1) },
          query: $route.query
        }"
        :class="{ active: isActive(item) }"
        :aria-current="isActive(item) ? 'page' : undefined"
      >
        <span v-if="meta.pages[item.fileId]?.icon" aria-hidden="true">{{
          meta.pages[item.fileId].icon
        }}</span>
        {{ pageTitle(item.name) }}
      </router-link>
      <site-nav
        v-if="item.isFolder && (current + '/').startsWith(item.path + '/')"
        :token="token"
        :folder="item.path"
        :current="current"
        :load="load"
      />
    </li>
  </ul>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { FolderMeta, INDEX_FILE, emptyMeta, isPageName, pageTitle } from '../composables/pageTree'
import type { SiteEntry } from '../composables/publicSite'

const props = defineProps<{
  token: string
  folder: string
  current: string
  load: (folder: string) => Promise<{ items: SiteEntry[]; meta: FolderMeta }>
}>()
const items = ref<SiteEntry[]>([])
const meta = ref<FolderMeta>(emptyMeta())

watch(
  () => props.folder,
  async () => {
    // a folder that can't be listed just has no entries in the navigation
    const r = await props.load(props.folder).catch((): null => null)
    if (!r) {
      return
    }
    items.value = r.items.filter((e) => e.isFolder || isPageName(e.name))
    meta.value = r.meta
  },
  { immediate: true }
)

function isActive(item: SiteEntry) {
  return props.current === item.path || props.current === `${item.path}/${INDEX_FILE}`
}
</script>

<style scoped>
.site-nav {
  list-style: none;
  margin: 0;
  padding: 0;
}
.site-nav .site-nav {
  padding-inline-start: 16px;
}
.site-nav a {
  display: flex;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 8px;
  color: inherit;
  text-decoration: none;
  font-size: 14px;
}
.site-nav a:hover {
  background: #f1f4f5;
}
.site-nav a.active {
  background: #eef3f5;
  color: #20434f;
  font-weight: 600;
}
</style>
