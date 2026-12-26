<template>
  <!-- same structure as the New menu of the Files app (CreateOrUploadMenu) -->
  <oc-drop
    :title="$gettext('New')"
    :toggle="toggle"
    drop-id="pages-new-drop"
    class="ext:w-auto ext:min-w-3xs"
    mode="click"
    close-on-click
    padding-size="small"
  >
    <oc-list class="ext:py-2 ext:sm:first:pt-0 ext:sm:last:pb-0">
      <li>
        <oc-button class="ext:w-full" justify-content="left" appearance="raw" @click="ctx.newPage">
          <resource-icon :resource="pageIcon" />
          <span v-text="$gettext('Page')" />
        </oc-button>
      </li>
      <li>
        <oc-button
          class="ext:w-full"
          justify-content="left"
          appearance="raw"
          @click="ctx.newFolder(true)"
        >
          <resource-icon :resource="folderIcon" />
          <span v-text="$gettext('Folder with page')" />
        </oc-button>
      </li>
      <li>
        <oc-button
          class="ext:w-full"
          justify-content="left"
          appearance="raw"
          @click="ctx.newFolder(false)"
        >
          <resource-icon :resource="folderIcon" />
          <span v-text="$gettext('Folder')" />
        </oc-button>
      </li>
    </oc-list>
    <oc-list class="ext:py-2 ext:sm:first:pt-0 ext:sm:last:pb-0 ext:border-t">
      <li>
        <oc-button class="ext:w-full" justify-content="left" appearance="raw" @click="pickFiles">
          <oc-icon name="resource-type-file-upload" size-class="size-5" />
          <span v-text="$gettext('Files Upload')" />
        </oc-button>
        <input
          ref="input"
          type="file"
          multiple
          class="ext:hidden"
          :aria-label="$gettext('Files Upload')"
          @change="onUpload"
        />
      </li>
      <li>
        <oc-button class="ext:w-full" justify-content="left" appearance="raw" @click="pickImport">
          <oc-icon name="file-word" fill-type="line" size-class="size-5" />
          <span v-text="$gettext('Import Word or Markdown')" />
        </oc-button>
        <input
          ref="importInput"
          type="file"
          accept=".docx,.md,.markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/markdown"
          class="ext:hidden"
          :aria-label="$gettext('Import Word or Markdown')"
          @change="onImport"
        />
      </li>
    </oc-list>
  </oc-drop>
</template>

<script setup lang="ts">
import { useTemplateRef, unref } from 'vue'
import type { Resource } from '@opencloud-eu/web-client'
import { ResourceIcon } from '@opencloud-eu/web-pkg'
import { PAGE_EXT } from '../composables/pageTree'
import { usePagesContext } from '../composables/usePagesContext'

defineProps<{ toggle: string }>()
const ctx = usePagesContext()
const pageIcon = { type: 'file', extension: PAGE_EXT } as Resource
const folderIcon = { isFolder: true, extension: '' } as Resource

const input = useTemplateRef<HTMLInputElement>('input')
function pickFiles() {
  unref(input)?.click()
}
const importInput = useTemplateRef<HTMLInputElement>('importInput')
function pickImport() {
  unref(importInput)?.click()
}
function onImport(e: Event) {
  const el = e.target as HTMLInputElement
  const file = el.files?.[0]
  el.value = ''
  if (file) {
    ctx.importDocument(file)
  }
}
function onUpload(e: Event) {
  const el = e.target as HTMLInputElement
  const files = Array.from(el.files || [])
  el.value = ''
  if (files.length) {
    ctx.upload(files)
  }
}
</script>
