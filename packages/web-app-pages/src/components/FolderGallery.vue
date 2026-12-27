<template>
  <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4 p-0">
    <li v-for="item in items" :key="item.id" class="relative">
      <gallery-tile :space="space" :resource="item" />
    </li>
  </ul>
</template>

<script setup lang="ts">
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import GalleryTile from './GalleryTile.vue'

defineProps<{ space: SpaceResource; items: Resource[] }>()
</script>
