<!-- looks like the app that takes over, so the change goes unnoticed -->
<template>
  <section :aria-label="folder.name">
    <div class="oc-text-editor size-full">
      <text-editor-provider :editor="textEditor">
        <text-editor-selection-toolbar />
        <text-editor-content class="overflow-visible!" />
      </text-editor-provider>
    </div>
  </section>
</template>

<script setup lang="ts">
import { shallowRef, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import { type Resource, type SpaceResource, urlJoin } from '@opencloud-eu/web-client'
import { useFileLinkSuggestions } from '@opencloud-eu/web-pkg'
import {
  TextEditorContent,
  type TextEditorInstance,
  TextEditorProvider,
  TextEditorSelectionToolbar,
  useTextEditor
} from '@opencloud-eu/web-pkg/editor'
import { useFolderDraft } from '../composables/useFolderDraft'
import { indexFileNames } from '../helpers/pages'

const {
  space,
  folder,
  page = undefined,
  appEditor = null
} = defineProps<{
  space: SpaceResource
  folder: Resource
  /** the index file once it exists */
  page?: Resource
  /** the editor of the app that opens the index file */
  appEditor?: TextEditorInstance | null
}>()

const emit = defineEmits<{
  /** The app shows the page from now on, `reload` if it has to load it again. */
  (e: 'done', options: { reload: boolean }): void
}>()

const { $gettext } = useGettext()

// the file only exists after the first change
const { getLinkSuggestions } = useFileLinkSuggestions({
  space: () => space,
  resource: () => page ?? ({ path: urlJoin(folder.path, indexFileNames[0]) } as Resource)
})

const textEditor = useTextEditor({
  ariaLabel: folder.name,
  contentType: 'tiptap-json',
  currentResource: shallowRef({ name: indexFileNames[0], extension: 'ocnote' } as Resource),
  placeholder: $gettext('Write or type / for formatting options...'),
  tableOfContents: true,
  linkSuggestions: { getItems: getLinkSuggestions },
  onUpdate: () => onChange()
})

const { onChange, onPageAppeared, save } = useFolderDraft({
  space,
  folder: () => folder,
  draft: textEditor,
  getAppEditor: () => appEditor,
  onDone: (options) => emit('done', options)
})

watch(
  () => page?.id,
  (id) => {
    if (id) {
      onPageAppeared()
    }
  }
)

defineExpose({
  /** Saves what the app didn't take over yet. Resolves to false if the draft has to stay open. */
  save,
  textEditor,
  focus: () => textEditor.focus()
})
</script>
