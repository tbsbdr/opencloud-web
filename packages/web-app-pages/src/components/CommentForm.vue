<template>
  <form @submit.prevent="submit">
    <span class="mb-0.5 block text-sm" aria-hidden="true" v-text="label" />
    <!-- submits before the editor takes the keys as a new line -->
    <div
      class="pages-comment-editor rounded-lg border border-role-outline bg-role-surface focus-within:outline-2 focus-within:outline-role-secondary"
      @keydown.enter.meta.capture.stop.prevent="submit"
      @keydown.enter.ctrl.capture.stop.prevent="submit"
    >
      <text-editor-provider :editor="textEditor">
        <text-editor-toolbar :actions-to-display="actionIds" :show-status="false" />
        <text-editor-content />
      </text-editor-provider>
    </div>
    <div class="mt-2 flex flex-wrap justify-end gap-2">
      <slot />
      <oc-button appearance="filled" size="small" submit="submit" :disabled="!canSubmit">
        {{ submitLabel }}
      </oc-button>
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, unref } from 'vue'
import {
  TextEditorContent,
  TextEditorProvider,
  TextEditorToolbar,
  useTextEditor
} from '@opencloud-eu/web-pkg/editor'

const { label, submitLabel } = defineProps<{ label: string; submitLabel: string }>()
const emit = defineEmits<{ (e: 'submit', text: string): void }>()

/** Markdown. Whoever stores it also empties it. */
const text = defineModel<string>({ default: '' })

const actionIds = ['bold', 'bullet-list', 'ordered-list']
const textEditor = useTextEditor({
  contentType: 'markdown',
  modelValue: text,
  ariaLabel: () => label,
  autofocus: false,
  slashCommands: false,
  onUpdate: (content) => {
    text.value = content
  }
})
const canSubmit = computed(() => !unref(textEditor.isEmpty))

defineExpose({ focus: () => unref(textEditor.editor)?.commands.focus('end') })

function submit() {
  const content = textEditor.getContent().trim()
  if (content) {
    // the editor doesn't follow the model while somebody writes in it
    textEditor.setContent('')
    emit('submit', content)
  }
}
</script>

<style>
.pages-comment-editor .text-editor-content .ProseMirror {
  min-height: 4.5rem;
  padding: 8px 12px;
  font-size: 0.875rem;
}
/* nothing to move in a few lines */
.pages-comment-editor .drag-handle-controls {
  display: none;
}
</style>
