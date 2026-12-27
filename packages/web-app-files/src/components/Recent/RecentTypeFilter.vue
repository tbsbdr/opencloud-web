<template>
  <div class="my-2 flex flex-wrap gap-2" role="group" :aria-label="$gettext('Type')">
    <oc-button
      v-for="{ type, label, icon } in options"
      :key="type"
      class="files-recent-type h-[32px] rounded-full px-3 py-1"
      :appearance="type === selectedType ? 'filled' : 'outline'"
      :color-role="type === selectedType ? 'secondaryContainer' : 'secondary'"
      :aria-pressed="(type === selectedType).toString()"
      gap-size="small"
      @click="selectedType = type === selectedType ? undefined : type"
    >
      <oc-icon :icon="icon" size-class="size-4" />
      <span v-text="label" />
    </oc-button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useGettext } from 'vue3-gettext'
import { RecentType } from '../../helpers/recent'

const selectedType = defineModel<RecentType | undefined>()

const { $gettext } = useGettext()

const options = computed((): { type: RecentType; label: string; icon: string }[] => [
  { type: 'page', label: $gettext('Pages'), icon: 'resource-type-note' },
  { type: 'document', label: $gettext('Documents'), icon: 'resource-type-document' },
  { type: 'spreadsheet', label: $gettext('Spreadsheets'), icon: 'resource-type-spreadsheet' },
  { type: 'presentation', label: $gettext('Presentations'), icon: 'resource-type-presentation' },
  { type: 'pdf', label: $gettext('PDFs'), icon: 'resource-type-pdf' },
  { type: 'image', label: $gettext('Images'), icon: 'resource-type-image' },
  { type: 'folder', label: $gettext('Folders'), icon: 'resource-type-folder' }
])
</script>

<style>
@layer components {
  /* like the filter chips */
  .files-recent-type {
    outline-color: var(--color-role-outline-variant);
  }
}
</style>
