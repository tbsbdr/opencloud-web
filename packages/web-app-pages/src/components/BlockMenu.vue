<template>
  <div
    v-if="pos !== null"
    ref="root"
    class="pages-block-menu absolute z-10 w-60 rounded-lg border bg-role-surface p-1 shadow-lg"
    :style="{ top: `${top}px`, left: `${left}px` }"
    role="menu"
    :aria-label="$gettext('Block actions')"
    @keydown.esc.stop="close(true)"
    @keydown.down.prevent="focusStep(1)"
    @keydown.up.prevent="focusStep(-1)"
    @mousedown.prevent
  >
    <ul class="pages-menu-list" role="none">
      <li
        v-for="item in items.filter((x) => !x.heading || sectionId)"
        :key="item.label"
        role="none"
        class="relative"
        @mouseenter="sub = item.sub || null"
      >
        <oc-button
          appearance="raw"
          justify-content="left"
          role="menuitem"
          class="w-full"
          :class="item.danger ? 'text-role-error' : ''"
          :aria-haspopup="item.sub ? 'menu' : undefined"
          :aria-expanded="item.sub ? sub === item.sub : undefined"
          @click="item.sub ? openSub(item.sub) : run(item.run!)"
          @keydown.right="item.sub && openSub(item.sub)"
        >
          <oc-icon :name="item.icon" :fill-type="item.fill || 'line'" size="small" />
          <span class="flex-1 text-left" v-text="item.label" />
          <kbd v-if="item.key" class="text-xs text-role-on-surface-variant">{{ item.key }}</kbd>
          <oc-icon v-if="item.sub" name="arrow-right-s" size="small" />
        </oc-button>
        <!-- progressive disclosure: rarer choices wait in a submenu, like Loop and Notion -->
        <ul
          v-if="item.sub && sub === item.sub"
          class="pages-submenu absolute z-10 w-56 rounded-lg border bg-role-surface p-1 shadow-lg"
          role="menu"
          :aria-label="item.label"
          @keydown.left.stop="closeSub"
        >
          <li v-for="c in subItems[item.sub]" :key="c.label" role="none">
            <oc-button
              appearance="raw"
              justify-content="left"
              role="menuitem"
              class="w-full"
              @click="run(c.run!)"
            >
              <oc-icon :name="c.icon" :fill-type="c.fill || 'line'" size="small" />
              <span class="flex-1 text-left" v-text="c.label" />
              <kbd v-if="c.key" class="text-xs text-role-on-surface-variant">{{ c.key }}</kbd>
            </oc-button>
          </li>
        </ul>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, unref, useTemplateRef } from 'vue'
import { useMessages } from '@opencloud-eu/web-pkg'
import { useGettext } from 'vue3-gettext'
import type { Editor } from '@tiptap/vue-3'
import { blockAt, deleteBlock, duplicateBlock, moveBlock } from '../composables/editorCommands'

const props = defineProps<{ editor: Editor | null }>()
const { $gettext } = useGettext()
const mod = navigator.platform.startsWith('Mac') ? '⌘' : 'Ctrl+'
const pos = ref<number | null>(null)
const top = ref(0)
const left = ref(0)
const root = useTemplateRef<HTMLElement>('root')

type Cmd = (e: Editor, p: number) => unknown
function inBlock(fn: (c: ReturnType<Editor['chain']>) => ReturnType<Editor['chain']>): Cmd {
  return (e, p) =>
    fn(
      e
        .chain()
        .focus()
        .setTextSelection(blockAt(e, p)!.start + 1)
    ).run()
}
type Item = {
  label: string
  icon: string
  fill?: 'line' | 'none'
  key?: string
  danger?: boolean
  heading?: boolean
  sub?: 'turn' | 'move'
  run?: Cmd
}
const turnInto: Item[] = [
  { label: $gettext('Text'), icon: 'text', fill: 'none', run: inBlock((c) => c.clearNodes()) },
  {
    label: $gettext('Heading 1'),
    icon: 'h-1',
    fill: 'none',
    run: inBlock((c) => c.setHeading({ level: 1 }))
  },
  {
    label: $gettext('Heading 2'),
    icon: 'h-2',
    fill: 'none',
    run: inBlock((c) => c.setHeading({ level: 2 }))
  },
  {
    label: $gettext('Heading 3'),
    icon: 'h-3',
    fill: 'none',
    run: inBlock((c) => c.setHeading({ level: 3 }))
  },
  {
    label: $gettext('Bullet list'),
    icon: 'list-unordered',
    fill: 'none',
    run: inBlock((c) => c.clearNodes().toggleBulletList())
  },
  {
    label: $gettext('Checklist'),
    icon: 'list-check-3',
    fill: 'none',
    run: inBlock((c) => c.clearNodes().toggleTaskList())
  },
  {
    label: $gettext('Quote'),
    icon: 'double-quotes-l',
    fill: 'none',
    run: inBlock((c) => c.clearNodes().toggleBlockquote())
  },
  {
    label: $gettext('Code block'),
    icon: 'code-block',
    fill: 'none',
    run: inBlock((c) => c.clearNodes().toggleCodeBlock())
  }
]
const sectionId = ref<string | null>(null)
const { showMessage, showErrorMessage } = useMessages()
// headings carry a stable id from the table of contents; the page opens scrolled to ?section=id (a #hash doesn't survive the login redirect)
async function copySectionLink() {
  try {
    await navigator.clipboard.writeText(
      `${location.origin}${location.pathname}?section=${encodeURIComponent(unref(sectionId)!)}`
    )
    showMessage({ title: $gettext('Link to section copied') })
  } catch (e) {
    showErrorMessage({ title: $gettext('Link could not be copied'), errors: [e as Error] })
  }
}
const emit = defineEmits<{ (e: 'comment'): void }>()
// select the whole block, then the page opens its comment draft for it
function commentOnBlock(e: Editor, p: number) {
  const block = blockAt(e, p)!
  e.chain()
    .focus()
    .setTextSelection({ from: block.start + 1, to: block.start + block.node.nodeSize - 1 })
    .run()
  emit('comment')
}
const items: Item[] = [
  { label: $gettext('Turn into'), icon: 'text', fill: 'none', sub: 'turn' },
  { label: $gettext('Comment'), icon: 'chat-new', run: commentOnBlock },
  { label: $gettext('Copy link to section'), icon: 'link', heading: true, run: copySectionLink },
  { label: $gettext('Duplicate'), icon: 'file-copy', key: `${mod}D`, run: duplicateBlock },
  { label: $gettext('Move'), icon: 'arrow-up-down', sub: 'move' },
  { label: $gettext('Delete'), icon: 'delete-bin-5', key: 'Del', danger: true, run: deleteBlock }
]
const subItems: Record<'turn' | 'move', Item[]> = {
  turn: turnInto,
  move: [
    {
      label: $gettext('Move up'),
      icon: 'arrow-up',
      key: '⌥⇧↑',
      run: (e, p) => moveBlock(e, p, -1)
    },
    {
      label: $gettext('Move down'),
      icon: 'arrow-down',
      key: '⌥⇧↓',
      run: (e, p) => moveBlock(e, p, 1)
    }
  ]
}
const sub = ref<'turn' | 'move' | null>(null)
async function openSub(name: 'turn' | 'move') {
  sub.value = name
  await nextTick()
  root.value?.querySelector<HTMLElement>('.pages-submenu [role=menuitem]')?.focus()
}
function closeSub() {
  const name = unref(sub)
  sub.value = null
  root.value
    ?.querySelectorAll<HTMLElement>(':scope > ul > li > [role=menuitem]')
    [items.filter((x) => !x.heading || unref(sectionId)).findIndex((x) => x.sub === name)]?.focus()
}
// arrow keys walk the level that holds the focus
function focusStep(delta: number) {
  const current = document.activeElement as HTMLElement | null
  const level = current?.closest('[role=menu]')
  const list = Array.from(level?.querySelectorAll<HTMLElement>('[role=menuitem]') || []).filter(
    (el) => el.parentElement?.closest('[role=menu]') === level
  )
  const i = list.indexOf(current!)
  list[(i + delta + list.length) % list.length]?.focus()
}

function run(cmd: Cmd) {
  if (props.editor && pos.value !== null) {
    cmd(props.editor, pos.value)
  }
  close()
}
function onDoc(e: MouseEvent) {
  if (!root.value?.contains(e.target as Node)) {
    close()
  }
}
function close(refocus = false) {
  if (refocus) {
    // back to the text, so the next Escape doesn't land on the page body
    props.editor?.commands.focus()
  }
  pos.value = null
  sub.value = null
  document.removeEventListener('mousedown', onDoc, true)
}
async function open(at: number, coords: { top: number; left: number }) {
  pos.value = at
  const block = props.editor ? blockAt(props.editor, at) : null
  sectionId.value =
    block?.node.type.name === 'heading' ? block.node.attrs['data-toc-id'] || null : null
  top.value = coords.top
  left.value = coords.left
  await nextTick()
  root.value?.querySelector<HTMLElement>('[role=menuitem]')?.focus()
  document.addEventListener('mousedown', onDoc, true)
}
onBeforeUnmount(close)
defineExpose({ open })
</script>

<style scoped>
.pages-menu-list,
.pages-submenu {
  list-style: none;
  margin: 0;
  padding: 0;
}
.pages-submenu {
  top: -4px;
  left: calc(100% + 4px);
  padding: 4px;
}
.pages-menu-list :deep([role='menuitem']) {
  padding: 8px;
  border-radius: 8px;
  gap: 12px;
}
.pages-menu-list :deep([role='menuitem']:hover),
.pages-menu-list :deep([role='menuitem']:focus-visible),
.pages-menu-list :deep([role='menuitem'][aria-expanded='true']) {
  background: var(--oc-role-surface-container-high, #eef1f2);
}
</style>
