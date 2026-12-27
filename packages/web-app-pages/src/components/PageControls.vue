<!-- the buttons of the open file in the app bar, everything else is in the menu of the breadcrumb -->
<template>
  <div class="flex shrink-0 items-center gap-2">
    <context-action-menu
      v-if="menuSections.length"
      :menu-sections="menuSections"
      :action-options="{ space: undefined, resources: [topBar.resource] }"
    />
    <oc-button
      v-if="isFocusMode || canFocus"
      v-oc-tooltip="focusLabel"
      appearance="raw"
      class="pages-focus-mode p-1"
      :aria-label="focusLabel"
      @click="isFocusMode ? leaveFocusMode() : enterFocusMode()"
    >
      <oc-icon :name="isFocusMode ? 'fullscreen-exit' : 'fullscreen'" fill-type="line" />
    </oc-button>
  </div>
</template>

<script setup lang="ts">
import { computed, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import { ContextActionMenu, useFocusMode } from '@opencloud-eu/web-pkg'
import { useOpenPage } from '../composables/useOpenPage'
import { isTextPageName } from '../helpers/pages'

const { $gettext } = useGettext()
const { openPage } = useOpenPage()
const topBar = computed(() => unref(openPage)?.app?.topBar)

const { isFocusMode, isFocusModeSupported, enterFocusMode, leaveFocusMode } = useFocusMode()
const focusLabel = computed(() =>
  unref(isFocusMode) ? $gettext('Leave fullscreen') : $gettext('Write in fullscreen')
)
const canFocus = computed(() => {
  if (!isFocusModeSupported || !unref(openPage)) {
    return false
  }
  const { file } = unref(openPage)
  return !file || isTextPageName(file.name)
})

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
