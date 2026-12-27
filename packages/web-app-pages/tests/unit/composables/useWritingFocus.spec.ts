import { mock } from 'vitest-mock-extended'
import { nextTick, readonly, ref } from 'vue'
import { useFocusMode, useSideBar } from '@opencloud-eu/web-pkg'
import type { TextEditorInstance } from '@opencloud-eu/web-pkg/editor'
import { getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useWritingFocus } from '../../../src/composables/useWritingFocus'

vi.mock('@opencloud-eu/web-pkg', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  useFocusMode: vi.fn()
}))

describe('useWritingFocus', () => {
  it('closes the sidebar and lets the user go on writing, on the way in and out', async () => {
    const { isFocusMode, focus } = setup()
    isFocusMode.value = true
    await nextTick()
    expect(useSideBar().closeSideBar).toHaveBeenCalledTimes(1)
    expect(focus).toHaveBeenCalledTimes(1)

    isFocusMode.value = false
    await nextTick()
    expect(useSideBar().closeSideBar).toHaveBeenCalledTimes(1)
    expect(focus).toHaveBeenCalledTimes(2)
  })
  it('leaves fullscreen together with the view', () => {
    const { wrapper, leaveFocusMode } = setup()
    wrapper.unmount()
    expect(leaveFocusMode).toHaveBeenCalledTimes(1)
  })
})

function setup() {
  const isFocusMode = ref(false)
  const leaveFocusMode = vi.fn()
  vi.mocked(useFocusMode).mockReturnValue({
    ...mock<ReturnType<typeof useFocusMode>>(),
    isFocusMode: readonly(isFocusMode),
    leaveFocusMode
  })
  const focus = vi.fn()
  const textEditor = { editor: ref({ commands: { focus } }) } as unknown as TextEditorInstance
  const wrapper = getComposableWrapper(() => useWritingFocus(() => textEditor))
  return { wrapper, isFocusMode, leaveFocusMode, focus }
}
