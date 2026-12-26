<template>
  <router-link
    :to="location"
    class="flex min-w-0 items-center gap-2 text-role-on-surface no-underline"
  >
    <span v-if="icon" class="w-5 shrink-0 text-center" aria-hidden="true" v-text="icon" />
    <resource-icon v-else :resource="resource" size="small" class="shrink-0" />
    <span class="truncate" v-text="getPageName(resource)" />
  </router-link>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { ResourceIcon } from '@opencloud-eu/web-pkg'
import { createFolderLocation, createPageLocation, getPageName } from '../helpers/pages'

const {
  space,
  resource,
  icon = ''
} = defineProps<{
  space: SpaceResource
  /** a file or folder */
  resource: Resource
  /** an emoji, by default the icon of the format */
  icon?: string
}>()

const location = computed(() =>
  resource.isFolder ? createFolderLocation(space, resource) : createPageLocation(space, resource)
)
</script>
