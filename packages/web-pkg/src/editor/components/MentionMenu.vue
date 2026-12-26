<template>
  <oc-drop
    ref="dropRef"
    mode="manual"
    padding-size="small"
    class="z-10001"
    enforce-drop-on-mobile
    @hide-drop="closeMenu"
  >
    <div class="text-editor-mention-menu">
      <div v-if="loading" class="text-editor-mention-menu__status">
        <oc-spinner size="small" />
      </div>
      <ul v-else-if="items.length" class="text-editor-mention-menu__list">
        <li v-for="(item, index) in items" :key="item.id">
          <oc-button
            appearance="raw"
            class="text-editor-mention-menu__item"
            :class="{
              'text-editor-mention-menu__item--selected': index === selectedIndex
            }"
            @click="command(item)"
          >
            <UserAvatar :user-id="item.id" :user-name="item.label" :width="28" />
            <span
              class="text-editor-mention-menu__item-label"
              :title="item.label"
              v-text="item.label"
            />
          </oc-button>
        </li>
      </ul>
      <div v-else class="text-editor-mention-menu__status">
        {{ $gettext('No matching people') }}
      </div>
      <div v-if="hint && !loading" class="text-editor-mention-menu__hint">
        <oc-icon name="error-warning" fill-type="line" size="small" class="shrink-0" />
        <span v-text="hint" />
      </div>
    </div>
  </oc-drop>
</template>

<script setup lang="ts">
import { type ComponentPublicInstance, useTemplateRef } from 'vue'
import type { SuggestionProps } from '@tiptap/suggestion'
import { OcDrop } from '@opencloud-eu/design-system/components'
import UserAvatar from '../../components/Avatars/UserAvatar.vue'
import type { MentionItem } from '../types'
import { useSuggestionMenu } from '../composables/useSuggestionMenu'
import { MentionSuggestionPluginKey } from '../extensions/mentionSuggestionKey'

const props = defineProps<SuggestionProps<MentionItem> & { hint?: string }>()

const { selectedIndex, onKeyDown, onUpdate, closeMenu } = useSuggestionMenu({
  props,
  drop: useTemplateRef<ComponentPublicInstance<typeof OcDrop>>('dropRef'),
  selectedClass: 'text-editor-mention-menu__item--selected',
  pluginKey: MentionSuggestionPluginKey
})

defineExpose({ onUpdate, onKeyDown })
</script>

<style scoped>
@reference '@opencloud-eu/design-system/tailwind';

.text-editor-mention-menu {
  @apply min-w-[240px] max-w-[360px];
}

.text-editor-mention-menu__list {
  @apply list-none m-0 p-0 max-h-80 overflow-y-auto;
}

.text-editor-mention-menu__item {
  @apply w-full flex items-center justify-start gap-2 px-2 py-1.5 rounded-md;
  @apply bg-transparent border-0 cursor-pointer;
}

.text-editor-mention-menu__item-label {
  @apply text-sm truncate;
}

.text-editor-mention-menu__item--selected {
  @apply bg-role-secondary-container;
}

.text-editor-mention-menu__hint {
  @apply flex items-center gap-2 mt-1 pt-2 px-2 pb-1 border-t border-role-outline-variant text-xs opacity-70;
}

.text-editor-mention-menu__status {
  @apply min-h-9 flex items-center justify-center text-sm opacity-70 px-2 py-1;
}
</style>
