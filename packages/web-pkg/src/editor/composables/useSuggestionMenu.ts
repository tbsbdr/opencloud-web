import { type ComponentPublicInstance, nextTick, onMounted, ref, unref, watch } from 'vue'
import type { ShallowRef } from 'vue'
import type { PluginKey } from '@tiptap/pm/state'
import { exitSuggestion, type SuggestionProps } from '@tiptap/suggestion'
import type { OcDrop } from '@opencloud-eu/design-system/components'

/** The keyboard, position and closing of a menu that suggests something while the user types. */
export function useSuggestionMenu<T>({
  props,
  drop,
  selectedClass,
  pluginKey
}: {
  props: Readonly<SuggestionProps<T>>
  drop: Readonly<ShallowRef<ComponentPublicInstance<typeof OcDrop> | null>>
  /** the class of the selected item, it gets scrolled into view */
  selectedClass: string
  pluginKey: PluginKey
}) {
  const selectedIndex = ref(0)

  watch(
    () => props.items,
    () => {
      selectedIndex.value = 0
    }
  )

  watch(selectedIndex, async () => {
    await nextTick()
    document.querySelector(`.${selectedClass}`)?.scrollIntoView({ block: 'nearest' })
  })

  /** Whether the menu took the key, everything else is for the editor. */
  function onKeyDown(event: KeyboardEvent): boolean {
    if (event.key === 'Escape') {
      event.stopPropagation()
      return false
    }

    const itemCount = props.items.length
    if (!itemCount) {
      return false
    }

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        selectedIndex.value = (unref(selectedIndex) + 1) % itemCount
        return true
      case 'ArrowUp':
        event.preventDefault()
        selectedIndex.value = (unref(selectedIndex) - 1 + itemCount) % itemCount
        return true
      case 'Enter':
        event.preventDefault()
        props.command(props.items[unref(selectedIndex)])
        return true
      default:
        return false
    }
  }

  // the text cursor
  function getAnchorElement() {
    const rect = props.clientRect?.()
    if (!rect) {
      return null
    }
    return { getBoundingClientRect: () => rect, contextElement: props.editor.view.dom }
  }

  function onUpdate() {
    unref(drop)?.update?.({ anchorElement: getAnchorElement() })
  }

  function closeMenu() {
    if (!props.editor.isDestroyed) {
      exitSuggestion(props.editor.view, pluginKey)
    }
  }

  onMounted(async () => {
    await nextTick()
    unref(drop)?.show?.({ anchorElement: getAnchorElement(), noFocus: true })
  })

  return { selectedIndex, onKeyDown, onUpdate, closeMenu }
}
