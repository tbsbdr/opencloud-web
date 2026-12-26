<!-- above a file that is only for reading here, with the ways to edit it -->
<template>
  <div
    class="flex shrink-0 flex-wrap items-center gap-2 border-b border-role-outline-variant py-2 text-sm"
  >
    <oc-icon name="eye" fill-type="line" size="small" />
    <span class="me-auto" v-text="$gettext('Read only')" />
    <oc-button
      v-if="convertAction.isVisible(options)"
      appearance="filled"
      size="small"
      @click="convertAction.handler(options)"
    >
      {{ $gettext('Edit as page') }}
    </oc-button>
    <oc-button
      v-if="canEditOriginal"
      appearance="outline"
      size="small"
      @click="editorAction.handler(options)"
    >
      {{ $gettext('Edit original') }}
    </oc-button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { DavPermission } from '@opencloud-eu/web-client/webdav'
import type { FileAction } from '@opencloud-eu/web-pkg'
import { useConvertToPageAction } from '../composables/useConvertToPageAction'

const { space, page, editorAction } = defineProps<{
  space: SpaceResource
  page: Resource
  /** opens the file in its app */
  editorAction: FileAction
}>()

const { action: convertAction } = useConvertToPageAction()
const options = computed(() => ({ space, resources: [page] }))
const canEditOriginal = computed(() =>
  [DavPermission.Updateable, DavPermission.FileUpdateable].some((permission) =>
    page.permissions?.includes(permission)
  )
)
</script>
