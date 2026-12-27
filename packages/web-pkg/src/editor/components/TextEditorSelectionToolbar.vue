<!-- the toolbar next to the selected text, for views without a toolbar of their own -->
<template>
  <BubbleMenu
    v-if="textEditor.editor.value && !textEditor.readonly.value"
    :editor="textEditor.editor.value"
    :should-show="shouldShow"
    :options="{ placement: 'bottom-start' }"
    class="text-editor-selection-toolbar z-10"
  >
    <TextEditorToolbar
      ref="toolbar"
      class="w-lg max-w-[calc(100vw-3rem)] rounded-md border border-role-border bg-role-surface px-1 shadow-lg"
      :actions-to-display="[...viewActionIds, ...actionIds]"
      :show-status="false"
      @keydown.esc.stop="textEditor.editor.value.commands.focus()"
    />
  </BubbleMenu>
</template>

<script setup lang="ts">
import { computed, inject, unref, useTemplateRef } from 'vue'
import { useEventListener } from '@vueuse/core'
import { isTextSelection, type Editor } from '@tiptap/core'
import { BubbleMenu } from '@tiptap/vue-3/menus'
import type { TextEditorInstance } from '../types'
import TextEditorToolbar from './TextEditorToolbar.vue'

const textEditor = inject<TextEditorInstance>('textEditor')!

// what applies to a selection, the slash menu has everything that inserts something
const actionIds = [
  'turn-into',
  'font-size',
  'text-color',
  'background-color',
  'bold',
  'italic',
  'underline',
  'strikethrough',
  'code-inline',
  'subscript',
  'superscript',
  'bullet-list',
  'ordered-list',
  'task-list',
  'text-align',
  'line-height',
  'link'
]

const viewActionIds = computed(() =>
  (unref(textEditor.state.viewActions) ?? [])
    // the block menu still has the others
    .filter(({ showInToolbar }) => showInToolbar !== false)
    .map(({ id }) => id)
)

function shouldShow({ editor, element }: { editor: Editor; element: HTMLElement }) {
  const { selection, doc } = editor.state
  // images and tables bring controls of their own, code has no formats
  if (!isTextSelection(selection) || selection.$from.parent.type.spec.code) {
    return false
  }
  if (!doc.textBetween(selection.from, selection.to).length) {
    return false
  }
  // the menus of the toolbar live somewhere else in the page
  const { activeElement } = document
  return (
    editor.view.hasFocus() ||
    element.contains(activeElement) ||
    !!activeElement?.closest('.oc-drop')
  )
}

// the usual shortcut for the toolbar of an editor, Tab only gets there after everything in the text
const toolbar = useTemplateRef<InstanceType<typeof TextEditorToolbar>>('toolbar')
useEventListener(document, 'keydown', (event) => {
  const element: HTMLElement = unref(toolbar)?.$el
  const isShortcut = event.altKey && event.key === 'F10'
  if (!isShortcut || !element?.isConnected || !unref(textEditor.editor)?.view.hasFocus()) {
    return
  }
  event.preventDefault()
  element.querySelector<HTMLElement>('button:not(:disabled, [tabindex="-1"])')?.focus()
})
</script>
