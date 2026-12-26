<template>
  <div>
    <div
      v-if="coverStyle"
      class="pages-cover mb-6 h-44 rounded-xl bg-cover bg-center"
      :style="coverStyle"
    />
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
      <cover-picker
        :cover="meta.cover"
        :can-upload="canUploadCover"
        :is-uploading="isUploading"
        @change="(cover) => decorate({ cover })"
        @upload="uploadCover"
      />
      <slot />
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
import { computed, markRaw, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import { isPublicSpaceResource, type Resource, type SpaceResource } from '@opencloud-eu/web-client'
import {
  EmojiPickerModal,
  getVaultClaim,
  useExtensionRegistry,
  useModals
} from '@opencloud-eu/web-pkg'
import CoverPicker from './CoverPicker.vue'
import { usePageCover } from '../composables/usePageCover'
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

const { coverStyle, isUploading, uploadCover } = usePageCover({
  space: () => space,
  meta: () => unref(meta),
  decorate
})
// the image of a page in a vault would lie outside of it, where it isn't encrypted
const extensionRegistry = useExtensionRegistry()
const canUploadCover = computed(
  () => !isPublicSpaceResource(space) && !getVaultClaim(extensionRegistry, space, resource.path)
)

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
