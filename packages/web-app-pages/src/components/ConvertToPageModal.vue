<!-- creates a page with the content of an Office file, which itself stays as it is -->
<template>
  <div class="flex flex-col gap-3 text-sm">
    <p class="m-0" v-text="$gettext('The content becomes a new page next to the file.')" />
    <p class="m-0" v-text="limits" />
    <p
      class="m-0"
      v-text="$gettext('The original stays as it is. Later changes to it do not reach the page.')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useGettext } from 'vue3-gettext'
import { dirname, type Resource, type SpaceResource } from '@opencloud-eu/web-client'
import { type Modal, useClientService } from '@opencloud-eu/web-pkg'
import { usePageConversion } from '../composables/usePageConversion'
import { usePageFiles } from '../composables/usePageFiles'
import { useSubpages } from '../composables/useSubpages'
import { getExtension } from '../helpers/pages'

const { space, resource } = defineProps<{
  modal: Modal
  space: SpaceResource
  resource: Resource
}>()

const { $gettext } = useGettext()
const { webdav } = useClientService()
const { convertToPage } = usePageConversion()
const { createPage } = usePageFiles()
const { createAndOpen } = useSubpages()

const limits = computed(() => {
  switch (getExtension(resource.name)) {
    case 'xlsx':
      return $gettext('Every sheet becomes a table with values. Formulas and charts are left out.')
    case 'pptx':
      return $gettext(
        'Every slide becomes a section with its texts, tables and images. The layout, charts and notes are left out.'
      )
    default:
      return $gettext(
        'Headings, lists, tables, links and images come along. Fonts, colors and the page layout are left out.'
      )
  }
})

function onConfirm() {
  return createAndOpen(space, async () => {
    const { path, name } = resource
    const { body } = await webdav.getFileContents(space, { path }, { responseType: 'arraybuffer' })
    return createPage(space, dirname(path) || '/', await convertToPage(name, body))
  })
}
defineExpose({ onConfirm })
</script>
