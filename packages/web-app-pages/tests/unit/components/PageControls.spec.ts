import { readonly, ref } from 'vue'
import type { Resource } from '@opencloud-eu/web-client'
import { useFocusMode } from '@opencloud-eu/web-pkg'
import { defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import PageControls from '../../../src/components/PageControls.vue'
import { type OpenPage, useOpenPage } from '../../../src/composables/useOpenPage'

vi.mock('@opencloud-eu/web-pkg', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  useFocusMode: vi.fn()
}))

const note = { name: 'Plan.ocnote' } as Resource
const image = { name: 'Plan.png' } as Resource

describe('PageControls', () => {
  it.each([
    { name: 'a text', openPage: { file: note }, expected: true },
    { name: 'the first words in a folder', openPage: {}, expected: true },
    { name: 'an image', openPage: { file: image }, expected: false },
    { name: 'no page', openPage: null, expected: false },
    { name: 'a browser without it', openPage: { file: note }, isSupported: false, expected: false }
  ])('offers fullscreen for $name: $expected', ({ openPage, isSupported, expected }) => {
    const { wrapper } = getWrapper({ openPage, isSupported })
    expect(wrapper.find('.pages-focus-mode').exists()).toBe(expected)
  })
  it('turns fullscreen on', async () => {
    const { wrapper, focusMode } = getWrapper({ openPage: { file: note } })
    const button = wrapper.find('.pages-focus-mode')
    expect(button.attributes('aria-label')).toBe('Write in fullscreen')
    await button.trigger('click')
    expect(focusMode.enterFocusMode).toHaveBeenCalledTimes(1)
  })
  it('always offers a way out', async () => {
    const { wrapper, focusMode } = getWrapper({ openPage: { file: image }, isActive: true })
    const button = wrapper.find('.pages-focus-mode')
    expect(button.attributes('aria-label')).toBe('Leave fullscreen')
    await button.trigger('click')
    expect(focusMode.leaveFocusMode).toHaveBeenCalledTimes(1)
  })
})

function getWrapper({
  openPage,
  isSupported = true,
  isActive = false
}: {
  openPage: Partial<OpenPage> | null
  isSupported?: boolean
  isActive?: boolean
}) {
  useOpenPage().openPage.value = openPage as OpenPage
  const focusMode = {
    isFocusMode: readonly(ref(isActive)),
    isFocusModeSupported: isSupported,
    enterFocusMode: vi.fn(),
    leaveFocusMode: vi.fn()
  }
  vi.mocked(useFocusMode).mockReturnValue(focusMode)
  const wrapper = mount(PageControls, { global: { plugins: defaultPlugins() } })
  return { wrapper, focusMode }
}
