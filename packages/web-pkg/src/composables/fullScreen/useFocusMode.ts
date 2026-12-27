import { readonly, ref, unref } from 'vue'

const isFocusMode = ref(false)

function syncFocusMode() {
  // also with Esc, or a video that was shown in fullscreen in between
  if (!document.fullscreenElement) {
    isFocusMode.value = false
    document.removeEventListener('fullscreenchange', syncFocusMode)
  }
}

/**
 * Fullscreen for the content alone: header, navigation and app bar are gone until the user leaves
 * it. The view with the content has to offer a way out, and leave it when it goes away.
 */
export function useFocusMode() {
  async function enterFocusMode() {
    // the whole document, menus and dialogs are not part of the content
    await document.documentElement.requestFullscreen()
    document.addEventListener('fullscreenchange', syncFocusMode)
    isFocusMode.value = true
  }

  async function leaveFocusMode() {
    if (unref(isFocusMode)) {
      await document.exitFullscreen()
    }
  }

  return {
    isFocusMode: readonly(isFocusMode),
    /** Phones may only show videos in fullscreen. */
    isFocusModeSupported: !!document.fullscreenEnabled,
    enterFocusMode,
    leaveFocusMode
  }
}
