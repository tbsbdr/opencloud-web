import { onBeforeUnmount, unref, watch } from 'vue'
import { useFocusMode, useSideBar } from '@opencloud-eu/web-pkg'
import type { TextEditorInstance } from '@opencloud-eu/web-pkg/editor'

/** Writing goes on where the cursor was when the user turns fullscreen on or off. */
export function useWritingFocus(textEditor: () => TextEditorInstance | null | undefined) {
  const { isFocusMode, leaveFocusMode } = useFocusMode()
  const sideBar = useSideBar()

  watch(
    isFocusMode,
    (isActive) => {
      if (isActive) {
        sideBar.closeSideBar()
      }
      unref(textEditor()?.editor)?.commands.focus(null, { scrollIntoView: false })
    },
    { flush: 'post' }
  )
  onBeforeUnmount(leaveFocusMode)

  return { isFocusMode }
}
