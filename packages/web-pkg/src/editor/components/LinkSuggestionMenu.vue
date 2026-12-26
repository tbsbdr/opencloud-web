<template>
  <oc-drop
    ref="dropRef"
    mode="manual"
    padding-size="small"
    class="z-10001"
    enforce-drop-on-mobile
    @hide-drop="closeMenu"
  >
    <div class="w-80 max-w-full">
      <ul v-if="items.length" class="m-0 max-h-80 list-none overflow-y-auto p-0">
        <li v-for="(item, index) in items" :key="item.id">
          <oc-button
            appearance="raw"
            class="w-full rounded-md px-2 py-1.5"
            justify-content="left"
            :class="{ [`${selectedClass} bg-role-secondary-container`]: index === selectedIndex }"
            @click="command(item)"
          >
            <resource-icon
              v-if="item.resource"
              :resource="item.resource"
              size="medium"
              class="shrink-0"
            />
            <oc-icon v-else name="add" fill-type="line" class="shrink-0" />
            <span class="flex min-w-0 flex-col text-start">
              <span class="truncate text-sm font-medium" v-text="item.label" />
              <span
                class="truncate text-xs text-role-on-surface-variant"
                v-text="item.description"
              />
            </span>
          </oc-button>
        </li>
      </ul>
      <div v-else class="flex min-h-9 items-center justify-center px-2 py-1 text-sm">
        <oc-spinner v-if="loading" size="small" :aria-label="$gettext('Searching')" />
        <span v-else role="status" v-text="message" />
      </div>
    </div>
  </oc-drop>
</template>

<script setup lang="ts">
import { type ComponentPublicInstance, computed, useTemplateRef } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { SuggestionProps } from '@tiptap/suggestion'
import { OcDrop } from '@opencloud-eu/design-system/components'
import ResourceIcon from '../../components/FilesList/ResourceIcon.vue'
import { useSuggestionMenu } from '../composables/useSuggestionMenu'
import { LinkSuggestionPluginKey } from '../extensions/linkSuggestionKey'
import type { LinkSuggestion } from '../types'

const props = defineProps<SuggestionProps<LinkSuggestion>>()

const { $gettext } = useGettext()
const selectedClass = 'text-editor-link-suggestion--selected'

const {
  selectedIndex,
  onKeyDown: onMenuKeyDown,
  onUpdate,
  closeMenu
} = useSuggestionMenu({
  props,
  drop: useTemplateRef<ComponentPublicInstance<typeof OcDrop>>('dropRef'),
  selectedClass,
  pluginKey: LinkSuggestionPluginKey
})

const message = computed(() =>
  props.query.trim() ? $gettext('No matching files') : $gettext('Type the name of a file or folder')
)

function onKeyDown(event: KeyboardEvent) {
  // who is faster than the search doesn't want a new line
  return (props.loading && event.key === 'Enter') || onMenuKeyDown(event)
}

defineExpose({ onUpdate, onKeyDown })
</script>
