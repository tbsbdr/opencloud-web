<template>
  <div>
    <div
      v-if="coverStyle"
      class="pages-cover mb-6 h-44 rounded-xl bg-cover bg-center"
      :style="coverStyle"
    />
    <div class="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sm empty:hidden">
      <template v-if="canDecorate">
        <oc-button appearance="raw" size="small" class="pages-choose-icon" @click="chooseIcon">
          <oc-icon name="emotion-happy" fill-type="line" size="small" />
          <span v-text="properties.icon ? $gettext('Change icon') : $gettext('Add icon')" />
        </oc-button>
        <oc-button
          v-if="properties.icon"
          appearance="raw"
          size="small"
          class="pages-remove-icon"
          @click="decorate({ icon: '' })"
        >
          <span v-text="$gettext('Remove icon')" />
        </oc-button>
        <cover-picker
          :cover="properties.cover"
          @change="(cover) => decorate({ cover })"
          @upload="uploadCover"
        />
      </template>
      <slot />
    </div>
    <div
      v-if="properties.icon"
      class="pages-icon mb-4 text-6xl leading-none"
      aria-hidden="true"
      v-text="properties.icon"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, markRaw, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { EmojiPickerModal, useMessages, useModals } from '@opencloud-eu/web-pkg'
import type { TextEditorInstance } from '@opencloud-eu/web-pkg/editor'
import CoverPicker from './CoverPicker.vue'
import { usePageDecoration } from '../composables/usePageDecoration'
import { toDataUrl } from '../helpers/import/images'
import { getCoverStyle } from '../helpers/pageProperties'

// it is part of the note, everybody loads it with the text
const maxCoverSize = 1200

const {
  space,
  resource,
  textEditor = null
} = defineProps<{
  space: SpaceResource
  /** the file, or the folder for the page of a folder */
  resource: Resource
  /** the editor of the page, null until it is there */
  textEditor?: TextEditorInstance | null
}>()

const { $gettext } = useGettext()
const { dispatchModal } = useModals()
const { showErrorMessage } = useMessages()
const { properties, canDecorate, decorate } = usePageDecoration({
  space: () => space,
  resource: () => resource,
  textEditor: () => textEditor
})
const coverStyle = computed(() => getCoverStyle(unref(properties).cover))

async function uploadCover(file: File) {
  const editor = textEditor
  try {
    const cover = await toDataUrl(file, maxCoverSize)
    // unless the user went to another page meanwhile
    if (editor === textEditor) {
      decorate({ cover })
    }
  } catch (error) {
    console.error(error)
    showErrorMessage({ title: $gettext('This image could not be read'), errors: [error] })
  }
}

function chooseIcon() {
  dispatchModal({
    elementClass: 'w-auto',
    title: $gettext('Choose an icon'),
    hideActions: true,
    customComponent: markRaw(EmojiPickerModal),
    focusTrapInitial: false,
    onConfirm: (icon: string) => decorate({ icon })
  })
}
</script>
