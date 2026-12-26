import { onBeforeUnmount, onMounted, unref, type Ref } from 'vue'

const FOCUSABLE = 'button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])'

/**
 * A panel takes the focus when it opens, so Escape and Tab work right away, and gives it back
 * to where it came from when it closes.
 */
export function useDialogFocus(root: Ref<HTMLElement | null>) {
  const previous = document.activeElement as HTMLElement | null
  onMounted(() => {
    const el = unref(root)
    if (el && !el.contains(document.activeElement)) {
      el.querySelector<HTMLElement>(FOCUSABLE)?.focus()
    }
  })
  onBeforeUnmount(() => {
    if (previous?.isConnected) {
      previous.focus()
    }
  })
}
