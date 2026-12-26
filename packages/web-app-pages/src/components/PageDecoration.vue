<template>
  <div>
    <div v-if="canDecorate" class="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
      <oc-button appearance="raw" size="small" class="pages-choose-icon" @click="chooseIcon">
        <oc-icon name="emotion-happy" fill-type="line" size="small" />
        <span v-text="meta.icon ? $gettext('Change icon') : $gettext('Add icon')" />
      </oc-button>
      <oc-button
        v-if="meta.icon"
        appearance="raw"
        size="small"
        class="pages-remove-icon"
        @click="decorate({ icon: '' })"
      >
        <span v-text="$gettext('Remove icon')" />
      </oc-button>
    </div>
    <div
      v-if="meta.icon"
      class="pages-icon mb-4 text-6xl leading-none"
      aria-hidden="true"
      v-text="meta.icon"
    />
  </div>
</template>

<script setup lang="ts">
import { markRaw } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { EmojiPickerModal, useModals } from '@opencloud-eu/web-pkg'
import { usePageDecoration } from '../composables/usePageDecoration'

const {
  space,
  resource,
  folder = null
} = defineProps<{
  space: SpaceResource
  /** the file, or the folder for the page of a folder */
  resource: Resource
  /** the folder that is open */
  folder?: Resource | null
}>()

const { $gettext } = useGettext()
const { dispatchModal } = useModals()
const { meta, canDecorate, decorate } = usePageDecoration({
  space: () => space,
  resource: () => resource,
  folder: () => folder
})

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
