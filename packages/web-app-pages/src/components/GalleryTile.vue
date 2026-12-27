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
        <span v-if="properties.icon" v-text="properties.icon" />
        <resource-icon v-else :resource="resource" size="xlarge" />
      </template>
    </div>
    <page-link
      class="p-3 text-sm after:absolute after:inset-0"
      :space="space"
      :resource="resource"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, unref, useTemplateRef } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useIsVisible } from '@opencloud-eu/design-system/composables'
import { ResourceIcon, useFilesViewScrollContainer } from '@opencloud-eu/web-pkg'
import PageLink from './PageLink.vue'
import { useCoverStyle } from '../composables/useCoverStyle'
import { usePageProperties } from '../composables/usePageProperties'

const { space, resource } = defineProps<{ space: SpaceResource; resource: Resource }>()

// the link in it loads them
const { getProperties } = usePageProperties()
const properties = computed(() => getProperties(space, resource))

// only what the user gets to see costs requests
const { isVisible } = useIsVisible({
  target: useTemplateRef<HTMLElement>('tile'),
  root: useFilesViewScrollContainer()
})
const { coverStyle } = useCoverStyle({
  space: () => space,
  cover: () => unref(properties).cover,
  file: () => (unref(isVisible) && !resource.isFolder ? resource : undefined),
  dimensions: [400, 400]
})
</script>
