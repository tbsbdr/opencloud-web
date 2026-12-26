<template>
  <div
    v-show="pos"
    class="pages-bubble"
    :style="pos ? { top: `${pos.top}px`, left: `${pos.left}px` } : undefined"
    @mousedown.prevent
  >
    <!-- the Notes toolbar, limited to text formatting; its dropdowns (colors, size, align) come along -->
    <div class="pages-bubble-row">
      <TextEditorToolbar class="pages-bubble-tools" :actions-to-display="formatActions" />
      <span v-oc-tooltip="$gettext('More formatting and elements')" class="pages-bubble-more">
        <menu-button :items="moreItems" :aria-label="$gettext('More formatting and elements')">
          <template #trigger><oc-icon name="more-2" /></template>
        </menu-button>
      </span>
      <oc-button
        v-oc-tooltip="$gettext('Comment')"
        appearance="raw"
        class="pages-bubble-comment"
        :aria-label="$gettext('Comment')"
        @click="$emit('comment')"
      >
        <oc-icon name="chat-new" fill-type="line" />
      </oc-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, toRef, unref, watch } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import { TextEditorToolbar } from '@opencloud-eu/web-pkg/editor'
import { useGettext } from 'vue3-gettext'
import MenuButton from './MenuButton.vue'
import type { MenuItem } from '../types'
import { blockAt } from '../composables/editorCommands'
import { usePageAi } from '../composables/pageAi'

// Loop-style: formatting appears at the selection instead of a permanent toolbar.
const props = defineProps<{ editor: Editor | null; container: HTMLElement | null }>()
defineEmits<{ (e: 'comment'): void }>()
const pos = ref<{ top: number; left: number } | null>(null)
const { $gettext } = useGettext()

// everything beyond the everyday marks, grouped (progressive disclosure like Loop's dropdowns)
type Chain = ReturnType<Editor['chain']>
function cmd(fn: (c: Chain) => Chain) {
  return () => props.editor && fn(props.editor.chain().focus()).run()
}
const moreItems = computed<MenuItem[]>(() => [
  {
    section: $gettext('Format'),
    label: $gettext('Inline code'),
    icon: 'code',
    run: cmd((c) => c.toggleCode())
  },
  {
    label: $gettext('Subscript'),
    icon: 'subscript',
    fill: 'none',
    run: cmd((c) => c.toggleSubscript())
  },
  {
    label: $gettext('Superscript'),
    icon: 'superscript',
    fill: 'none',
    run: cmd((c) => c.toggleSuperscript())
  },
  {
    label: $gettext('Clear formatting'),
    icon: 'format-clear',
    fill: 'none',
    run: cmd((c) => c.unsetAllMarks())
  },
  {
    section: $gettext('Paragraph'),
    label: $gettext('Align left'),
    icon: 'align-left',
    fill: 'none',
    run: cmd((c) => c.setTextAlign('left'))
  },
  {
    label: $gettext('Align center'),
    icon: 'align-center',
    fill: 'none',
    run: cmd((c) => c.setTextAlign('center'))
  },
  {
    label: $gettext('Align right'),
    icon: 'align-right',
    fill: 'none',
    run: cmd((c) => c.setTextAlign('right'))
  },
  {
    label: $gettext('Bullet list'),
    icon: 'list-unordered',
    fill: 'none',
    run: cmd((c) => c.toggleBulletList())
  },
  {
    label: $gettext('Numbered list'),
    icon: 'list-ordered',
    fill: 'none',
    run: cmd((c) => c.toggleOrderedList())
  },
  {
    label: $gettext('Checklist'),
    icon: 'list-check-3',
    fill: 'none',
    run: cmd((c) => c.toggleTaskList())
  },
  // the toolbar's own sizes, so it shows them as active; Default removes the setting
  {
    section: $gettext('Text size'),
    label: $gettext('Small'),
    icon: 'font-size-2',
    fill: 'none',
    run: cmd((c) => c.setFontSize('14px'))
  },
  {
    label: $gettext('Default'),
    icon: 'font-size-2',
    fill: 'none',
    run: cmd((c) => c.unsetFontSize())
  },
  {
    label: $gettext('Large'),
    icon: 'font-size-2',
    fill: 'none',
    run: cmd((c) => c.setFontSize('20px'))
  },
  {
    section: $gettext('Line spacing'),
    label: $gettext('Default'),
    icon: 'line-height',
    fill: 'none',
    run: cmd((c) => c.unsetLineHeight())
  },
  {
    label: '1.5',
    icon: 'line-height',
    fill: 'none',
    run: cmd((c) => c.setLineHeight('1.5'))
  },
  { label: '2', icon: 'line-height', fill: 'none', run: cmd((c) => c.setLineHeight('2')) },
  {
    section: $gettext('Insert'),
    label: $gettext('Link to page …'),
    icon: 'links',
    run: insertPageLink
  },
  { label: $gettext('Element below …'), icon: 'add-box', run: insertBelow },
  ...aiItems()
])
// the user's own AI on the selection; without settings the menu offers to set it up
const ai = usePageAi(toRef(() => props.editor))
function aiItems(): MenuItem[] {
  if (!unref(ai.configured)) {
    return [
      {
        section: $gettext('AI'),
        label: $gettext('Set up AI …'),
        icon: 'sparkling',
        run: ai.openSettings
      }
    ]
  }
  return [
    {
      section: $gettext('AI'),
      label: $gettext('Summarize'),
      icon: 'file-list-3',
      run: () => ai.onSelection('summarize')
    },
    { label: $gettext('Rewrite'), icon: 'quill-pen', run: () => ai.onSelection('rewrite') },
    {
      label: $gettext('Translate to %{language}', { language: 'English' }),
      icon: 'translate-2',
      fill: 'none',
      run: () => ai.onSelection('translate', 'English')
    },
    ...(ai.uiLanguage
      ? [
          {
            label: $gettext('Translate to %{language}', { language: ai.uiLanguage }),
            icon: 'translate-2',
            fill: 'none' as const,
            run: () => ai.onSelection('translate', ai.uiLanguage!)
          }
        ]
      : []),
    { label: $gettext('Continue writing'), icon: 'edit-2', run: () => ai.onSelection('continue') }
  ]
}
// typing [[ after the selection opens the page search (LinkSuggest)
function insertPageLink() {
  const editor = props.editor
  editor?.chain().focus().setTextSelection(editor.state.selection.to).insertContent('[[').run()
}
// the same grouped insert menu as the + next to a block
function insertBelow() {
  const editor = props.editor
  const block = editor && blockAt(editor, editor.state.selection.from)
  if (block) {
    editor.commands.openSlashCommandMenu(block.start)
  }
}
const width = 440

// progressive disclosure like Loop: the everyday marks, the rest sits behind the dropdowns,
// the slash menu and shortcuts
const formatActions = [
  'bold',
  'italic',
  'underline',
  'strikethrough',
  'text-color',
  'background-color',
  'turn-into',
  'link'
]

function update() {
  const editor = props.editor
  const selection = editor?.state.selection
  // node selections (images, tables) bring their own controls
  if (
    !editor ||
    !selection ||
    selection.empty ||
    !props.container ||
    'node' in selection ||
    selection.$from.parent.type.spec.code
  ) {
    pos.value = null
    return
  }
  const start = editor.view.coordsAtPos(selection.from)
  const end = editor.view.coordsAtPos(selection.to)
  const box = props.container.getBoundingClientRect()
  const left = Math.min(Math.max(0, start.left - box.left - 40), Math.max(0, box.width - width))
  // below the selection so it doesn't cover the line above; flips up near the window edge
  const below = end.bottom + 60 < window.innerHeight
  pos.value = { top: below ? end.bottom - box.top + 8 : start.top - box.top - 56, left }
}
function onBlur({ event }: { event: FocusEvent }) {
  // keep it open while one of its dropdowns (teleported to the body) is used
  const next = event.relatedTarget as HTMLElement | null
  if (next?.closest('.pages-bubble, .oc-drop, .tippy-box')) {
    return
  }
  pos.value = null
}
watch(
  () => props.editor,
  (editor, old) => {
    old?.off('selectionUpdate', update).off('blur', onBlur)
    editor?.on('selectionUpdate', update).on('blur', onBlur)
  },
  { immediate: true }
)
onBeforeUnmount(() => props.editor?.off('selectionUpdate', update).off('blur', onBlur))
</script>

<style scoped>
.pages-bubble {
  position: absolute;
  z-index: 5;
  width: fit-content;
  max-width: 100%;
  border-radius: 12px;
  background: var(--oc-role-surface, #fff);
  border: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.12);
  padding: 0 4px;
}
.pages-bubble-row {
  display: flex;
  align-items: center;
}
.pages-bubble-tools {
  flex: 1;
  min-width: 0;
}
.pages-bubble-more {
  flex: none;
  padding: 8px;
}
.pages-bubble-comment {
  flex: none;
  margin-inline-end: 4px;
  padding: 8px;
  border-inline-start: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  border-radius: 0;
}
.pages-bubble :deep(.text-editor-toolbar) {
  border-bottom: 0;
}
/* presence is shown in the page header already */
.pages-bubble :deep(.text-editor-toolbar-status) {
  display: none;
}
</style>
