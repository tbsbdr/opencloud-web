<template>
  <router-link
    class="flex gap-2 rounded-lg px-3 py-2 text-sm text-role-on-surface hover:bg-role-surface-container"
    :class="{ 'bg-role-surface-container font-semibold': isActive }"
    :aria-current="isActive ? 'page' : undefined"
    :to="{ params: { ...route.params, item: path.split('/').filter(Boolean) }, query: route.query }"
  >
    <slot />
  </router-link>
</template>

<script setup lang="ts">
import { useRoute } from '@opencloud-eu/web-pkg'

const { path, isActive } = defineProps<{ path: string; isActive: boolean }>()
const route = useRoute()
</script>
