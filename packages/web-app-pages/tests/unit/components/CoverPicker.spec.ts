import { defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import CoverPicker from '../../../src/components/CoverPicker.vue'

const OcDrop = { name: 'OcDrop', template: '<div><slot /></div>' }

describe('CoverPicker', () => {
  it('offers colors with a name', async () => {
    const wrapper = getWrapper({ cover: 'color:#cfe6f1' })
    const [first, second] = wrapper.findAll('.pages-cover-color')
    expect(first.attributes()).toMatchObject({ 'aria-label': 'Light blue', 'aria-pressed': 'true' })
    expect(second.attributes('aria-pressed')).toBe('false')
    await second.trigger('click')
    expect(wrapper.emitted('change')).toEqual([['color:#e0e0ff']])
  })
  it('hands over an image, also the same one twice', async () => {
    const wrapper = getWrapper({ canUpload: true })
    const file = new File([''], 'a.png')
    const input = wrapper.find('input')
    for (let i = 0; i < 2; i++) {
      Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
      await input.trigger('change')
    }
    expect(wrapper.emitted('upload')).toEqual([[file], [file]])
  })
  it('only offers what is possible', () => {
    const wrapper = getWrapper()
    expect(wrapper.find('.pages-upload-cover').exists()).toBe(false)
    expect(wrapper.find('.pages-remove-cover').exists()).toBe(false)
  })
  it('removes the cover', async () => {
    const wrapper = getWrapper({ cover: 'file:a' })
    await wrapper.find('.pages-remove-cover').trigger('click')
    expect(wrapper.emitted('change')).toEqual([['']])
  })
})

function getWrapper(props: { cover?: string; canUpload?: boolean } = {}) {
  return mount(CoverPicker, {
    props,
    global: { plugins: defaultPlugins(), stubs: { OcDrop } }
  })
}
