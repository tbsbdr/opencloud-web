<template>
  <div class="relative flex items-start gap-2">
    <!-- keeps the focus in the title, leaving it would rename the page meanwhile -->
    <oc-button
      v-if="canRename && canSuggest()"
      v-oc-tooltip="$gettext('Suggest a title')"
      class="pages-suggest-title top-0.5 p-2 lg:absolute lg:end-full lg:me-1.5"
      appearance="raw"
      :aria-label="$gettext('Suggest a title')"
      :aria-busy="isSuggesting"
      @mousedown.prevent
      @click="suggestTitle"
    >
      <oc-spinner v-if="isSuggesting" size="small" />
      <oc-icon v-else name="sparkling" fill-type="line" />
    </oc-button>
    <label class="sr-only" :for="titleId" v-text="$gettext('Page title')" />
    <!-- the copy of the title behind the field gives it the height of all its lines -->
    <div
      class="pages-prose-title grid min-w-0 flex-1 after:invisible after:[grid-area:1/1] after:min-w-0 after:whitespace-pre-wrap after:wrap-anywhere after:content-[attr(data-title)_'_']"
      :data-title="title || $gettext('Untitled')"
    >
      <textarea
        :id="titleId"
        v-model="title"
        class="pages-title w-full min-w-0 resize-none overflow-hidden whitespace-pre-wrap wrap-anywhere border-0 bg-transparent p-0 outline-none [font:inherit] [grid-area:1/1] [letter-spacing:inherit]"
        rows="1"
        :readonly="!canRename"
        :placeholder="$gettext('Untitled')"
        @keydown.enter.prevent="emit('leave')"
        @blur="rename"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { usePageTitle } from '../composables/usePageTitle'
import { useSuggestTitle } from '../composables/useSuggestTitle'

const { space, resource, save } = defineProps<{
  space: SpaceResource
  /** the file, or the folder for the page of a folder */
  resource: Resource
  /** saves pending changes, resolves to false if that failed */
  save: () => Promise<boolean>
}>()

const emit = defineEmits<{
  /** The user is done with the title. Moving the focus on renames. */
  (e: 'leave'): void
}>()

const titleId = useId()
const { title, canRename, rename } = usePageTitle({
  space: () => space,
  resource: () => resource,
  save
})
const { canSuggest, isSuggesting, suggestTitle } = useSuggestTitle({
  space: () => space,
  page: () => resource,
  save
})
</script>
