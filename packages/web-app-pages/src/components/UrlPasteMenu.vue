<template>
  <div
    v-if="state"
    ref="root"
    class="pages-paste-menu"
    :style="{ top: `${state.top}px`, left: `${state.left}px` }"
    role="menu"
    :aria-label="$gettext('Show pasted link as')"
    @keydown.esc.stop="closeAndReturn"
    @keydown.down.prevent="move(1)"
    @keydown.up.prevent="move(-1)"
    @mousedown.prevent
  >
    <p v-text="$gettext('Show pasted link as')" />
    <oc-button
      appearance="raw"
      justify-content="left"
      role="menuitem"
      class="ext:w-full"
      @click="closeAndReturn"
    >
      <oc-icon name="link" fill-type="line" size="small" /> {{ $gettext('Link') }}
    </oc-button>
    <oc-button
      appearance="raw"
      justify-content="left"
      role="menuitem"
      class="ext:w-full"
      @click="choose('card')"
    >
      <oc-icon name="layout-top" fill-type="line" size="small" /> {{ $gettext('Card') }}
    </oc-button>
    <oc-button
      v-if="state.embeddable"
      appearance="raw"
      justify-content="left"
      role="menuitem"
      class="ext:w-full"
      @click="choose('embed')"
    >
      <oc-icon name="play-circle" fill-type="line" size="small" />
      {{ $gettext('Embed (video, map)') }}
    </oc-button>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useTemplateRef, unref } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import { embedSrc } from '@opencloud-eu/web-pkg/editor'

// After a bare URL is pasted (as a link), offer to turn it into a card or an embed.
const props = defineProps<{ editor: Editor | null; container: HTMLElement | null }>()
const state = ref<{
  url: string
  from: number
  to: number
  top: number
  left: number
  embeddable: boolean
} | null>(null)
const root = useTemplateRef<HTMLElement>('root')

function close() {
  state.value = null
  document.removeEventListener('mousedown', onDoc, true)
  props.editor?.view.dom.removeEventListener('keydown', onEditorKey, true)
  props.editor?.off('update', close)
}
function closeAndReturn() {
  close()
  props.editor?.commands.focus()
}
function items() {
  return Array.from(unref(root)?.querySelectorAll<HTMLElement>('[role=menuitem]') || [])
}
function move(step: number) {
  const list = items()
  const i = list.indexOf(document.activeElement as HTMLElement)
  list[(i + step + list.length) % list.length]?.focus()
}
// the caret stays in the text so typing goes on; Arrow down enters the offer, Escape drops it
function onEditorKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    close()
  } else if (e.key === 'ArrowDown') {
    e.preventDefault()
    items()[0]?.focus()
  }
}
function onDoc(e: MouseEvent) {
  if (!unref(root)?.contains(e.target as Node)) {
    close()
  }
}
function choose(kind: 'card' | 'embed') {
  const s = unref(state)
  if (s && props.editor) {
    const chain = props.editor.chain().focus().deleteRange({ from: s.from, to: s.to })
    ;(kind === 'card' ? chain.insertLinkCard(s.url) : chain.insertEmbed(s.url)).run()
  }
  close()
}
/** Call with the cursor position from before the paste; runs once the paste is applied. */
async function offer(url: string, from: number) {
  await nextTick()
  const editor = props.editor
  if (!editor || !props.container) {
    return
  }
  const to = editor.state.selection.from
  const c = editor.view.coordsAtPos(to)
  const box = props.container.getBoundingClientRect()
  state.value = {
    url,
    from,
    to,
    top: c.bottom - box.top + 6,
    left: c.left - box.left,
    embeddable: !!embedSrc(url)
  }
  document.addEventListener('mousedown', onDoc, true)
  editor.view.dom.addEventListener('keydown', onEditorKey, true)
  // typing on dismisses the offer, like in Loop and Notion
  setTimeout(() => editor.on('update', close))
}
onBeforeUnmount(close)
defineExpose({ offer })
</script>

<style scoped>
.pages-paste-menu {
  position: absolute;
  z-index: 10;
  width: 220px;
  padding: 4px;
  border-radius: 12px;
  border: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  background: var(--oc-role-surface, #fff);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
}
.pages-paste-menu p {
  margin: 4px 8px;
  font-size: 0.75rem;
  font-weight: 600;
  opacity: 0.75;
}
</style>
