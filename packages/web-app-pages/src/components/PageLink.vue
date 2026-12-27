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
import { computed, watch } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { ResourceIcon } from '@opencloud-eu/web-pkg'
import { usePageProperties } from '../composables/usePageProperties'
import { createFolderLocation, createPageLocation, getPageName } from '../helpers/pages'

const { space, resource } = defineProps<{
  space: SpaceResource
  /** a file or folder */
  resource: Resource
}>()

const { getProperties, loadProperties } = usePageProperties()
watch(
  () => resource,
  () => loadProperties(space, resource),
  { immediate: true }
)
const icon = computed(() => getProperties(space, resource).icon)

const location = computed(() =>
  resource.isFolder ? createFolderLocation(space, resource) : createPageLocation(space, resource)
)
</script>
