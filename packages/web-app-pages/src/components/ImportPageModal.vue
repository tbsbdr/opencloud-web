<template>
  <form class="flex flex-col gap-4" @submit.prevent="$emit('confirm')">
    <p
      class="m-0 text-sm"
      v-text="$gettext('The document becomes a new page. The file itself is not kept.')"
    />
    <label class="flex flex-col gap-2 text-sm">
      {{ $gettext('Word or Markdown file') }}
      <input type="file" accept=".docx,.md,.markdown" @change="selectFile" />
    </label>
  </form>
</template>

<script setup lang="ts">
import { shallowRef, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { SpaceResource } from '@opencloud-eu/web-client'
import type { Modal } from '@opencloud-eu/web-pkg'
import { usePageConversion } from '../composables/usePageConversion'
import { usePageFiles } from '../composables/usePageFiles'
import { useSubpages } from '../composables/useSubpages'

const { space, folderPath } = defineProps<{
  modal: Modal
  space: SpaceResource
  folderPath: string
}>()
const emit = defineEmits<{
  (e: 'confirm'): void
  (e: 'update:confirmDisabled', value: boolean): void
}>()

const { $gettext } = useGettext()
const { convertToPage } = usePageConversion()
const { createPage } = usePageFiles()
const { createAndOpen } = useSubpages()

const file = shallowRef<File>()
function selectFile({ target }: Event) {
  file.value = (target as HTMLInputElement).files?.[0]
  emit('update:confirmDisabled', !unref(file))
}

function onConfirm() {
  return createAndOpen(space, async () => {
    const { name } = unref(file)
    return createPage(space, folderPath, await convertToPage(name, await unref(file).arrayBuffer()))
  })
}
defineExpose({ onConfirm })
</script>
