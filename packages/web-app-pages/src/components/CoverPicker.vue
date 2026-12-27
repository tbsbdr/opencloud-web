<template>
  <oc-button :id="toggleId" appearance="raw" size="small" class="pages-choose-cover">
    <oc-icon name="image" fill-type="line" size="small" />
    <span v-text="cover ? $gettext('Change cover') : $gettext('Add cover')" />
  </oc-button>
  <oc-drop :toggle="`#${toggleId}`" :title="$gettext('Cover')" :is-menu="false" close-on-click>
    <div class="flex flex-wrap gap-2" role="group" :aria-label="$gettext('Color')">
      <button
        v-for="{ value, label } in colors"
        :key="value"
        type="button"
        class="pages-cover-color h-6 w-9 cursor-pointer rounded-lg border border-role-outline-variant"
        :style="{ backgroundColor: value }"
        :aria-label="label"
        :aria-pressed="cover === `color:${value}`"
        @click="emit('change', `color:${value}`)"
      />
    </div>
    <oc-button
      v-if="canUpload"
      appearance="raw"
      class="pages-upload-cover mt-3 w-full"
      justify-content="left"
      :disabled="isUploading"
      @click="fileInput.click()"
    >
      <oc-icon name="upload" fill-type="line" size="small" />
      <span v-text="$gettext('Upload image')" />
    </oc-button>
    <oc-button
      v-if="cover"
      appearance="raw"
      class="pages-remove-cover mt-3 w-full"
      justify-content="left"
      @click="emit('change', '')"
    >
      <oc-icon name="delete-bin-5" fill-type="line" size="small" />
      <span v-text="$gettext('Remove cover')" />
    </oc-button>
  </oc-drop>
  <!-- outside of the drop, which is gone when the user picked a file. the button opens it. -->
  <input
    ref="fileInput"
    type="file"
    class="hidden"
    accept="image/jpeg,image/png,image/gif,image/webp,image/avif"
    @change="onFile"
  />
</template>

<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'
import { useGettext } from 'vue3-gettext'

const {
  cover = '',
  canUpload = false,
  isUploading = false
} = defineProps<{
  cover?: string
  canUpload?: boolean
  isUploading?: boolean
}>()

const emit = defineEmits<{
  /** an empty cover removes it */
  (e: 'change', cover: string): void
  (e: 'upload', file: File): void
}>()

const { $gettext } = useGettext()
const toggleId = useId()
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')

const colors = [
  { value: '#cfe6f1', label: $gettext('Light blue') },
  { value: '#e0e0ff', label: $gettext('Lavender') },
  { value: '#f4e9ff', label: $gettext('Light purple') },
  { value: '#dbe4e8', label: $gettext('Light gray') },
  { value: '#20434f', label: $gettext('Dark petrol') },
  { value: '#e2baff', label: $gettext('Purple') }
]

function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const [file] = input.files
  // so the same file can be picked again
  input.value = ''
  if (file) {
    emit('upload', file)
  }
}
</script>
