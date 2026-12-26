import { ref, unref } from 'vue'
import { getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useAppHeader, useHideAppHeaderOnScroll } from '../../../../src/composables/appHeader'

const { isHeaderHidden } = useAppHeader()

describe('useHideAppHeaderOnScroll', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('hides the header when scrolling down and shows it when scrolling up', () => {
    const { scrollTo } = getWrapper()
    scrollTo(100)
    expect(unref(isHeaderHidden)).toBe(true)
    scrollTo(60)
    expect(unref(isHeaderHidden)).toBe(false)
  })
  it('ignores tiny movements', () => {
    const { scrollTo } = getWrapper()
    scrollTo(100)
    scrollTo(97)
    expect(unref(isHeaderHidden)).toBe(true)
  })
  it('shows the header at the top', () => {
    const { scrollTo } = getWrapper()
    scrollTo(10)
    expect(unref(isHeaderHidden)).toBe(true)
    scrollTo(0)
    expect(unref(isHeaderHidden)).toBe(false)
  })
  it('stays hidden when the growing area moves the end of the content back', () => {
    const { scrollTo, area } = getWrapper()
    scrollTo(600)
    setSize(area, { clientHeight: 460 })
    scrollTo(540)
    expect(unref(isHeaderHidden)).toBe(true)
  })
  it('keeps the header if there is hardly anything to scroll', () => {
    const { scrollTo } = getWrapper({ scrollHeight: 500 })
    scrollTo(50)
    expect(unref(isHeaderHidden)).toBe(false)
  })
  it('ignores narrow areas like side panels', () => {
    const { scrollTo } = getWrapper({ clientWidth: 200 })
    scrollTo(100)
    expect(unref(isHeaderHidden)).toBe(false)
  })
  it('shows the header when the view goes away', () => {
    const { scrollTo, wrapper } = getWrapper()
    scrollTo(100)
    wrapper.unmount()
    expect(unref(isHeaderHidden)).toBe(false)
  })
})

function setSize(element: HTMLElement, size: Record<string, number>) {
  Object.entries(size).forEach(([key, value]) =>
    Object.defineProperty(element, key, { value, configurable: true })
  )
}

function getWrapper({ scrollHeight = 1000, clientWidth = 800 } = {}) {
  document.body.innerHTML =
    '<div id="web-content-header"></div><div id="view"><div id="area"></div></div>'
  setSize(document.getElementById('web-content-header'), { offsetHeight: 60 })
  const view = document.getElementById('view')
  const area = document.getElementById('area')
  setSize(view, { clientWidth: 800 })
  setSize(area, { clientHeight: 400, clientWidth, scrollHeight })

  useAppHeader().showHeader()
  const wrapper = getComposableWrapper(() => useHideAppHeaderOnScroll(ref(view)))

  function scrollTo(position: number) {
    area.scrollTop = position
    area.dispatchEvent(new Event('scroll'))
  }
  return { wrapper, area, scrollTo }
}
