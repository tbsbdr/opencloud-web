<!-- what can be done with a whole block, opens at the handle next to it -->
<template>
  <oc-drop
    ref="drop"
    class="text-editor-block-menu w-56"
    mode="manual"
    padding-size="small"
    :teleport="teleport"
    :title="$gettext('Block actions')"
    close-on-click
    enforce-drop-on-mobile
    @hide-drop="onClose"
  >
    <oc-list>
      <li v-for="action in blockActions" :key="action.id">
        <oc-button
          appearance="raw"
          justify-content="left"
          class="oc-menu-item-hover w-full p-1"
          :class="`block-action-${action.id}`"
          @click="action.run"
        >
          <oc-icon :name="action.icon" :fill-type="action.iconFillType ?? 'line'" size="small" />
          <span v-text="action.title" />
        </oc-button>
      </li>
    </oc-list>
    <template v-if="turnIntoActions.length">
      <h3
        class="m-0 mt-1 border-t px-1 pt-2 pb-1 text-xs text-role-on-surface-variant"
        v-text="$gettext('Turn into')"
      />
      <oc-list>
        <li v-for="action in turnIntoActions" :key="action.id">
          <oc-button
            appearance="raw"
            justify-content="left"
            class="oc-menu-item-hover w-full p-1"
            :class="`block-turn-into-${action.id}`"
            @click="turnInto(action)"
          >
            <oc-icon :name="action.icon" :fill-type="action.iconFillType || 'none'" size="small" />
            <span v-text="action.title" />
          </oc-button>
        </li>
      </oc-list>
    </template>
  </oc-drop>
</template>

<script setup lang="ts">
import { computed, inject, ref, unref, useTemplateRef, type Ref } from 'vue'
import type { ChainedCommands, Command } from '@tiptap/core'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import { useGettext } from 'vue3-gettext'
import { OcDrop } from '@opencloud-eu/design-system/components'
import type { EditorAction } from '../composables'
import type { TextEditorInstance } from '../types'

const emit = defineEmits<{ (e: 'close'): void }>()

const { $gettext } = useGettext()
const textEditor = inject<TextEditorInstance>('textEditor')!
const teleport = inject<Ref<string>>('textEditorTeleport', ref('body'))
const drop = useTemplateRef<InstanceType<typeof OcDrop>>('drop')

// The menu works on the selection and not on a position, because that one changes when somebody
// else writes something further up.
function getSelectedBlock() {
  const selection = unref(textEditor.editor)?.state.selection
  return selection instanceof NodeSelection ? selection : null
}

// these work with the text of the block, code has none like in the menu of selected text
const viewActions = computed(() => {
  const node = getSelectedBlock()?.node
  if (!isTextBlock() || node.type.spec.code || !node.textContent) {
    return []
  }
  // a menu inside of this one would be one too many
  return (unref(textEditor.state.viewActions) ?? [])
    .flatMap((action) => action.childActions ?? action)
    .map(toBlockAction)
})
// runs once the menu is closed, the view may want to have the focus afterwards
let pendingAction: EditorAction['toolbarAction'] | null = null
function toBlockAction({ id, title, icon, iconFillType, toolbarAction }: EditorAction) {
  return {
    id,
    title,
    icon,
    iconFillType,
    run: () => {
      const block = getSelectedBlock()
      if (block) {
        unref(textEditor.editor).commands.command(selectText(block.from + 1, block.to - 1))
        pendingAction = toolbarAction
      }
    }
  }
}

type BlockAction = Pick<EditorAction, 'id' | 'title' | 'icon' | 'iconFillType'> & {
  run: () => void
}
const blockActions = computed<BlockAction[]>(() => [
  {
    id: 'move-up',
    title: $gettext('Move up'),
    icon: 'arrow-up',
    run: () => run((chain) => chain.moveBlock('up'))
  },
  {
    id: 'move-down',
    title: $gettext('Move down'),
    icon: 'arrow-down',
    run: () => run((chain) => chain.moveBlock('down'))
  },
  {
    id: 'duplicate',
    title: $gettext('Duplicate'),
    icon: 'file-copy',
    run: () => run((chain) => chain.duplicateBlock())
  },
  {
    id: 'delete',
    title: $gettext('Delete'),
    icon: 'delete-bin-5',
    run: () => run((chain) => chain.deleteBlock())
  },
  ...unref(viewActions)
])
function run(command: (chain: ChainedCommands) => ChainedCommands) {
  // somebody else may have deleted the block in the meantime
  if (getSelectedBlock()) {
    command(unref(textEditor.editor).chain()).run()
  }
}

// a table or an image has no text that could become something else
const textBlocks = [
  'paragraph',
  'heading',
  'blockquote',
  'codeBlock',
  'bulletList',
  'orderedList',
  'taskList'
]
const listActions = ['bullet-list', 'ordered-list', 'task-list']
function isTextBlock() {
  return textBlocks.includes(getSelectedBlock()?.node.type.name)
}
const turnIntoActions = computed(() => {
  if (!isTextBlock()) {
    return []
  }
  const actions = textEditor.actionGroups().flatMap((group) => group.actions)
  return [
    ...(actions.find(({ id }) => id === 'turn-into')?.childActions ?? []),
    ...actions.filter(({ id }) => listActions.includes(id))
  ]
})
function turnInto(action: EditorAction) {
  const block = getSelectedBlock()
  if (!block) {
    return
  }
  const editor = unref(textEditor.editor)
  // back to plain paragraphs first, the actions of the toolbar would only wrap a list again
  editor
    .chain()
    .command(selectText(block.from + 1, block.to - 1))
    .clearNodes()
    .run()
  action.toolbarAction(editor)
  editor.commands.command(selectText(block.from + 1))
}

/** Selects the text between two positions, which may also be next to it, like in a list. */
function selectText(from: number, to = from): Command {
  return ({ tr }) => {
    tr.setSelection(TextSelection.between(tr.doc.resolve(from), tr.doc.resolve(to), 1))
    return true
  }
}

function open(pos: number, anchorElement: HTMLElement) {
  unref(textEditor.editor).commands.setNodeSelection(pos)
  return unref(drop).show({ anchorElement })
}
function onClose() {
  emit('close')
  const editor = unref(textEditor.editor)
  const action = pendingAction
  pendingAction = null
  if (editor && action) {
    editor.view.focus()
    action(editor)
    return
  }
  const block = getSelectedBlock()
  const chain = editor?.chain().focus()
  // the next letter must not replace the block
  if (block && !block.node.isAtom) {
    chain.command(selectText(block.from + 1))
  }
  chain?.run()
}
defineExpose({ open })
</script>
