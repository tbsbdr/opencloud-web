<template>
  <div
    ref="tile"
    class="overflow-hidden rounded-xl border border-role-outline-variant hover:bg-role-surface-container"
  >
    <div
      class="flex h-32 items-center justify-center bg-role-surface-container bg-cover bg-center text-5xl"
      :style="coverStyle"
      aria-hidden="true"
    >
      <template v-if="!coverStyle">
        <span v-if="pageMeta.icon" v-text="pageMeta.icon" />
        <resource-icon v-else :resource="resource" size="xlarge" />
      </template>
    </div>
    <page-link
      class="p-3 text-sm after:absolute after:inset-0"
      :space="space"
      :resource="resource"
      :icon="pageMeta.icon"
    />
  </div>
</template>

<script setup lang="ts">
import { unref, useTemplateRef } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useIsVisible } from '@opencloud-eu/design-system/composables'
import { ResourceIcon, useFilesViewScrollContainer } from '@opencloud-eu/web-pkg'
import PageLink from './PageLink.vue'
import { useCoverStyle } from '../composables/useCoverStyle'
import type { PageMeta } from '../helpers/folderMeta'

const { space, resource, pageMeta } = defineProps<{
  space: SpaceResource
  resource: Resource
  pageMeta: PageMeta
}>()

// only what the user gets to see costs requests
const { isVisible } = useIsVisible({
  target: useTemplateRef<HTMLElement>('tile'),
  root: useFilesViewScrollContainer()
})
const { coverStyle } = useCoverStyle({
  space: () => space,
  cover: () => (unref(isVisible) ? pageMeta.cover : undefined),
  file: () => (unref(isVisible) && !resource.isFolder ? resource : undefined),
  dimensions: [400, 400]
})
</script>
