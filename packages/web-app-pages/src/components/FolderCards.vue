<template>
  <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2 p-0">
    <li v-for="item in items" :key="item.id">
      <page-link
        class="rounded-xl border border-role-outline-variant px-4 py-3 hover:bg-role-surface-container"
        :space="space"
        :resource="item"
        :icon="meta.pages[item.fileId]?.icon"
      />
    </li>
  </ul>
</template>

<script setup lang="ts">
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import PageLink from './PageLink.vue'
import type { FolderMeta } from '../helpers/folderMeta'

defineProps<{ space: SpaceResource; items: Resource[]; meta: Readonly<FolderMeta> }>()
</script>
