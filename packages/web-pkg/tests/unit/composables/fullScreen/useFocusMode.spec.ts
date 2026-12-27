import { unref } from 'vue'
import { useFocusMode } from '../../../../src/composables/fullScreen/useFocusMode'

describe('useFocusMode', () => {
  let fullscreenElement: Element | null

  function setFullscreenElement(element: Element | null) {
    fullscreenElement = element
    document.dispatchEvent(new Event('fullscreenchange'))
    return Promise.resolve()
  }

  beforeEach(() => {
    fullscreenElement = null
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fullscreenElement
    })
    document.exitFullscreen = vi.fn(() => setFullscreenElement(null))
    document.documentElement.requestFullscreen = vi.fn(() =>
      setFullscreenElement(document.documentElement)
    )
  })

  it('is the same for everybody', async () => {
    const { enterFocusMode, leaveFocusMode } = useFocusMode()
    const { isFocusMode } = useFocusMode()
    await enterFocusMode()
    expect(unref(isFocusMode)).toBe(true)
    await leaveFocusMode()
    expect(unref(isFocusMode)).toBe(false)
  })
  it('ends when the browser leaves fullscreen, but not for a video in between', async () => {
    const { enterFocusMode, isFocusMode } = useFocusMode()
    await enterFocusMode()
    setFullscreenElement(document.createElement('video'))
    expect(unref(isFocusMode)).toBe(true)
    setFullscreenElement(null)
    expect(unref(isFocusMode)).toBe(false)
  })
  it('does not start when the browser refuses', async () => {
    vi.mocked(document.documentElement.requestFullscreen).mockRejectedValue(new TypeError())
    const { enterFocusMode, isFocusMode } = useFocusMode()
    await expect(enterFocusMode()).rejects.toThrow()
    expect(unref(isFocusMode)).toBe(false)
  })
  it('leaves the fullscreen of others alone', async () => {
    setFullscreenElement(document.createElement('video'))
    await useFocusMode().leaveFocusMode()
    expect(document.exitFullscreen).not.toHaveBeenCalled()
  })
})
