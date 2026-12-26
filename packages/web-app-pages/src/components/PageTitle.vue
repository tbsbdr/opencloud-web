<template>
  <div>
    <label class="sr-only" :for="titleId" v-text="$gettext('Page title')" />
    <!-- the copy of the title behind the field gives it the height of all its lines -->
    <div
      class="pages-prose-title grid after:invisible after:[grid-area:1/1] after:min-w-0 after:whitespace-pre-wrap after:wrap-anywhere after:content-[attr(data-title)_'_']"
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
</script>
