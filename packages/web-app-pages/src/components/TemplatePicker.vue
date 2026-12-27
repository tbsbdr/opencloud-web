<!-- something to start with, as long as the page is empty -->
<template>
  <section v-if="isShown" :aria-labelledby="headingId">
    <h2
      :id="headingId"
      class="m-0 mb-3 text-sm font-semibold text-role-on-surface-variant"
      v-text="$gettext('Start with a template')"
    />
    <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3 p-0">
      <li v-for="template in templates" :key="template.id">
        <oc-button
          appearance="raw"
          justify-content="left"
          gap-size="medium"
          class="size-full rounded-xl border border-role-outline-variant px-4 py-3 text-left"
          :class="`pages-template-${template.id}`"
          @click="apply(template)"
        >
          <oc-icon :name="template.icon" fill-type="line" />
          <span class="flex flex-col">
            <span class="font-semibold" v-text="template.title" />
            <span class="text-sm text-role-on-surface-variant" v-text="template.description" />
          </span>
        </oc-button>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, unref, useId } from 'vue'
import type { TextEditorInstance } from '@opencloud-eu/web-pkg/editor'
import { type PageTemplate, usePageTemplates } from '../composables/usePageTemplates'

const { editor } = defineProps<{ editor: TextEditorInstance }>()

const headingId = useId()
const { templates } = usePageTemplates()

const isShown = computed(() => {
  if (!unref(editor.editor) || unref(editor.readonly)) {
    return false
  }
  // while it connects, the text may still be on its way
  return unref(editor.isEmpty) && unref(editor.yjsStatus) !== 'connecting'
})

/** The place to start writing: the first row of a leading table, not its header. */
function getStart() {
  const { doc } = unref(editor.editor).state
  if (doc.firstChild.type.name !== 'table') {
    return 'start'
  }
  let start: number | undefined
  doc.descendants((node, pos) => {
    if (start === undefined && node.isTextblock && !node.childCount) {
      start = pos + 1
    }
    return start === undefined
  })
  return start ?? 'start'
}

function apply(template: PageTemplate) {
  // the button goes with the first change, the cursor belongs into the text then
  unref(editor.editor).commands.setContent(template.getContent())
  unref(editor.editor).commands.focus(getStart())
}
</script>
