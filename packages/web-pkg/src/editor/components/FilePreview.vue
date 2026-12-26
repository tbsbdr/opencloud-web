<template>
  <!-- the controls of a player don't move the block -->
  <div ref="root" class="text-editor-file-preview" @mousedown.stop>
    <p v-if="hasFailed" v-text="$gettext('No preview available for this file')" />
    <oc-spinner v-else-if="!preview" :aria-label="$gettext('Loading preview')" />
    <iframe v-else-if="preview.kind === 'pdf'" :src="preview.url" :title="name" />
    <img
      v-else-if="preview.kind === 'image'"
      :src="preview.url"
      :alt="name"
      @error="hasFailed = true"
    />
    <component
      :is="preview.kind"
      v-else
      :src="preview.url"
      :aria-label="name"
      controls
      preload="metadata"
      @error="hasFailed = true"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useGettext } from 'vue3-gettext'
import { useIsVisible } from '@opencloud-eu/design-system/composables'
import { useFilePreview } from '../composables/useFilePreview'

const { fileId, name } = defineProps<{
  fileId: string
  name: string
}>()

const { $gettext } = useGettext()
const { preview, hasFailed, load } = useFilePreview()

// a note can have many files, only those the reader gets to are worth loading
useIsVisible({
  target: useTemplateRef<HTMLElement>('root'),
  root: ref<Element>(null),
  onVisibleCallback: () => load(fileId)
})
</script>

<style scoped>
.text-editor-file-preview {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 120px;
  border-top: 1px solid var(--oc-role-outline-variant);
}
.text-editor-file-preview p {
  margin: 0;
  color: var(--oc-role-on-surface-variant);
}
.text-editor-file-preview iframe {
  width: 100%;
  height: 520px;
  border: 0;
}
.text-editor-file-preview :is(img, video) {
  max-width: 100%;
  max-height: 520px;
}
.text-editor-file-preview audio {
  width: 100%;
  margin: 0 16px;
}
</style>
