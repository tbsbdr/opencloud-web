<template>
  <section v-if="pages.length" class="pages-backlinks" :aria-label="$gettext('Linked from')">
    <h2 v-text="$gettext('Linked from')" />
    <ul>
      <li v-for="p in pages" :key="p.fileId">
        <router-link
          :to="{ name: 'pages', params: { driveAliasAndItem: space.driveAlias + p.path } }"
        >
          <oc-icon name="arrow-left-down" fill-type="line" size="small" />
          {{ title(p) }}
        </router-link>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { INDEX_FILE, dirname, pageTitle } from '../composables/pageTree'
import { useBacklinks } from '../composables/backlinks'

const props = defineProps<{ space: SpaceResource; resource: Resource }>()
const { find } = useBacklinks()
const pages = ref<Resource[]>([])

function title(p: Resource) {
  // a folder page is named after its folder
  return p.name === INDEX_FILE
    ? dirname(p.path).split('/').pop() || props.space.name
    : pageTitle(p.name)
}
watch(
  () => props.resource.fileId,
  async () => {
    pages.value = await find(props.space, props.resource).catch((): Resource[] => [])
  },
  { immediate: true }
)
</script>

<style scoped>
.pages-backlinks {
  margin-top: 32px;
  border-top: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  padding-top: 16px;
}
.pages-backlinks h2 {
  font-size: 0.875rem;
  font-weight: 600;
  margin: 0 0 8px;
  opacity: 0.8;
}
.pages-backlinks ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.pages-backlinks a {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  color: inherit;
  text-decoration: none;
}
.pages-backlinks a:hover {
  background: var(--oc-role-surface-container-high, #eef1f2);
}
</style>
