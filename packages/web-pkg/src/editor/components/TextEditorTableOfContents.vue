<!-- a dash for every heading at the edge of the text, the headings themselves show on hover -->
<template>
  <div class="text-editor-table-of-contents sticky top-1/2 z-20 h-0 self-start">
    <nav
      v-if="items.length"
      ref="navRef"
      class="absolute inset-s-0 @min-[840px]:inset-s-1 top-0 -translate-y-1/2"
      :aria-label="$gettext('Table of contents')"
      @pointerenter="onPointerEnter"
      @pointerleave="onPointerLeave"
      @focusout="onFocusOut"
    >
      <button
        v-show="!isOpen"
        ref="toggleRef"
        type="button"
        class="text-editor-table-of-contents-toggle flex max-h-[50vh] cursor-pointer flex-col overflow-hidden rounded-sm border-0 bg-transparent min-w-6 py-2 ps-0 pe-1 @min-[840px]:px-2"
        :aria-expanded="isOpen"
        :aria-label="$gettext('Show table of contents')"
        @click="openWithFocus"
      >
        <span
          v-for="item in items"
          :key="item.id"
          class="text-editor-table-of-contents-dash flex min-h-0.5 shrink grow-0 basis-2 items-center"
        >
          <span
            class="block h-0.5 rounded-full"
            :class="[
              item.id === activeId ? 'bg-role-on-surface' : 'bg-role-outline',
              dashWidths[Math.min(getDepth(item), dashWidths.length - 1)]
            ]"
          />
        </span>
      </button>
      <div
        v-if="isOpen"
        class="flex max-h-[60vh] w-64 flex-col rounded-xl border border-role-outline-variant bg-role-surface p-2 shadow-lg"
      >
        <ul
          ref="listRef"
          class="relative m-0 min-h-0 list-none overflow-y-auto border-s border-role-outline-variant p-0"
        >
          <li v-for="item in items" :key="item.id">
            <oc-button
              appearance="raw"
              justify-content="left"
              no-hover
              class="text-editor-table-of-contents-item w-full rounded-none rounded-e-sm border-s-2 py-1 pe-2 text-sm hover:bg-role-surface-container-highest"
              :class="
                item.id === activeId
                  ? 'border-role-on-surface text-role-on-surface'
                  : 'border-transparent text-role-on-surface-variant'
              "
              :style="{ paddingInlineStart: `${0.75 + getDepth(item) * 0.75}rem` }"
              :title="item.textContent"
              :aria-current="item.id === activeId ? 'location' : undefined"
              @click="onSelect($event, item)"
            >
              <span class="truncate" v-text="item.textContent" />
            </oc-button>
          </li>
        </ul>
      </div>
    </nav>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, unref, useTemplateRef, watch } from 'vue'
import { onClickOutside, useEventListener, useTimeoutFn } from '@vueuse/core'
import type { TableOfContentDataItem } from '@tiptap/extension-table-of-contents'
import { useGettext } from 'vue3-gettext'
import type { TextEditorInstance } from '../types'

const { editor, scrollContainer = null } = defineProps<{
  editor: TextEditorInstance
  scrollContainer?: HTMLElement | null
}>()

const { $gettext } = useGettext()

// by how deep a heading is, the last one counts for all below
const dashWidths = ['w-3', 'w-2', 'w-1']

const isOpen = ref(false)
const navRef = useTemplateRef<HTMLElement>('navRef')
const toggleRef = useTemplateRef<HTMLButtonElement>('toggleRef')
const activeId = ref<string | null>(null)
const listRef = useTemplateRef<HTMLUListElement>('listRef')
const isNavigating = ref(false)
const { start: settleNavigation } = useTimeoutFn(() => (isNavigating.value = false), 150, {
  immediate: false
})

const items = computed(() =>
  (unref(editor.state.tableOfContents) ?? []).filter(({ textContent }) => textContent.trim())
)
// a text that starts with second level headings isn't indented as a whole
const topLevel = computed(() => Math.min(...unref(items).map(({ level }) => level)))
function getDepth({ level }: TableOfContentDataItem) {
  return level - unref(topLevel)
}

// a moment to come back if the pointer slips off
const { start: closeSoon, stop: keepOpen } = useTimeoutFn(() => (isOpen.value = false), 200, {
  immediate: false
})

// a finger has nothing to hover with, it taps the dashes like the keyboard does
function onPointerEnter({ pointerType }: PointerEvent) {
  if (pointerType === 'mouse') {
    keepOpen()
    isOpen.value = true
  }
}
function onPointerLeave({ pointerType }: PointerEvent) {
  if (pointerType === 'mouse' && !hasFocus()) {
    closeSoon()
  }
}
function hasFocus() {
  return !!unref(navRef)?.contains(document.activeElement)
}
async function openWithFocus() {
  isOpen.value = true
  await nextTick()
  const list = unref(listRef)
  const entry = list?.querySelector<HTMLElement>('[aria-current="location"]')
  ;(entry ?? list?.querySelector('button'))?.focus({ preventScroll: true })
}
function onFocusOut({ relatedTarget }: FocusEvent) {
  if (relatedTarget && !unref(navRef)?.contains(relatedTarget as Node)) {
    isOpen.value = false
  }
}
async function close() {
  const hadFocus = hasFocus()
  keepOpen()
  isOpen.value = false
  await nextTick()
  if (hadFocus) {
    unref(toggleRef)?.focus({ preventScroll: true })
  }
}
// the focus can still be in the text while the mouse is here
useEventListener(
  document,
  'keydown',
  (event) => {
    if (event.key === 'Escape' && unref(isOpen)) {
      event.stopPropagation()
      close()
    }
  },
  { capture: true }
)
function onSelect(event: MouseEvent, item: TableOfContentDataItem) {
  scrollToHeading(item)
  // the list covers the text, only the mouse can just move away
  if ((event as PointerEvent).pointerType !== 'mouse') {
    close()
  }
}
onClickOutside(navRef, () => (isOpen.value = false))

// the editor may have rendered the heading again since it told about it
function getElement({ id, dom }: TableOfContentDataItem) {
  if (dom.isConnected) {
    return dom
  }
  const root = unref(editor.editor)?.view.dom
  return root?.querySelector<HTMLElement>(`[data-toc-id="${CSS.escape(id)}"]`) ?? null
}

function updateActiveId() {
  const headings = unref(items)
  if (!headings.length || !scrollContainer) {
    activeId.value = null
    return
  }

  const threshold = scrollContainer.getBoundingClientRect().top + 24
  const reached = headings.filter(
    (item) => getElement(item)?.getBoundingClientRect().top <= threshold
  )
  activeId.value = (reached.at(-1) ?? headings[0]).id
}

function scrollToHeading(item: TableOfContentDataItem) {
  isNavigating.value = true
  activeId.value = item.id
  getElement(item)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  settleNavigation()
}

function onScroll() {
  if (unref(isNavigating)) {
    settleNavigation()
    return
  }

  updateActiveId()
}

function revealActiveItem() {
  if (unref(isNavigating)) {
    return
  }

  const list = unref(listRef)
  const entry = list?.querySelector<HTMLElement>('[aria-current="location"]')
  if (!list || !entry) {
    return
  }

  list.scrollTop = entry.offsetTop - (list.clientHeight - entry.offsetHeight) / 2
}

useEventListener(() => scrollContainer, 'scroll', onScroll, { passive: true })
watch([items, () => scrollContainer], updateActiveId, { immediate: true })
watch([isOpen, activeId], revealActiveItem, { flush: 'post' })
</script>
