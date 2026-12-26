<!-- the buttons of the open file in the app bar, everything else is in the menu of the breadcrumb -->
<template>
  <div class="flex shrink-0 items-center gap-2">
    <context-action-menu
      v-if="menuSections.length"
      :menu-sections="menuSections"
      :action-options="{ space: undefined, resources: [topBar.resource] }"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, unref } from 'vue'
import { ContextActionMenu } from '@opencloud-eu/web-pkg'
import { useOpenPage } from '../composables/useOpenPage'

const { openPage } = useOpenPage()
const topBar = computed(() => unref(openPage)?.app?.topBar)

const menuSections = computed(() => {
  const items = (unref(topBar)?.mainActions ?? []).filter((action) => action.isVisible())
  if (!items.length || !unref(topBar).resource) {
    return []
  }
  return [
    {
      name: 'page-actions',
      items: items.map((action) => ({ ...action, class: 'p-1', hideLabel: true }))
    }
  ]
})
</script>
