import { onBeforeUnmount, readonly, Ref, ref, unref } from 'vue'
import { useEventListener } from '@vueuse/core'

// smaller movements don't count as scrolling into a direction
const minScrollDistance = 8

const isHeaderHidden = ref(false)

/** Whether the header of the application (`#web-content-header`) is moved out of the view. */
export function useAppHeader() {
  function showHeader() {
    isHeaderHidden.value = false
  }

  function hideHeader() {
    isHeaderHidden.value = true
  }

  return { isHeaderHidden: readonly(isHeaderHidden), showHeader, hideHeader }
}

/**
 * Hides the header of the application while the user scrolls down in the given element or in the
 * main scroll area inside of it, and shows it again when scrolling up.
 */
export function useHideAppHeaderOnScroll(container: Readonly<Ref<HTMLElement | null>>) {
  const { showHeader, hideHeader } = useAppHeader()
  const lastPositions = new WeakMap<HTMLElement, number>()

  function onScroll({ target }: Event) {
    const element = target as HTMLElement
    // side panels, menus and the like
    if (element.clientWidth < unref(container).clientWidth / 2) {
      return
    }

    const position = element.scrollTop
    if (position <= 0) {
      lastPositions.set(element, 0)
      showHeader()
      return
    }

    const distance = position - (lastPositions.get(element) ?? 0)
    if (Math.abs(distance) < minScrollDistance) {
      return
    }
    lastPositions.set(element, position)

    const maxPosition = element.scrollHeight - element.clientHeight
    if (distance < 0) {
      // the area grows when the header goes, which moves the end of the content back
      if (position < maxPosition - 1) {
        showHeader()
      }
      return
    }

    const header = document.getElementById('web-content-header')
    // without enough content to scroll, the header would come back right away
    const hasEnoughContent = maxPosition > (header?.offsetHeight ?? 0) * 2
    if (hasEnoughContent && !header?.querySelector(':focus-visible')) {
      hideHeader()
    }
  }

  // scroll events don't bubble, but the scroll area belongs to the app inside of the container
  useEventListener(container, 'scroll', onScroll, { capture: true, passive: true })
  onBeforeUnmount(showHeader)

  return { showHeader }
}
