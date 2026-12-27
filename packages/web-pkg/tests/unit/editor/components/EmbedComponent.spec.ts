import { nextTick } from 'vue'
import { defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import EmbedComponent from '../../../../src/editor/components/EmbedComponent.vue'

vi.mock('@tiptap/vue-3', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  NodeViewWrapper: { template: '<div><slot /></div>' }
}))

function getWrapper(url: string) {
  return mount(EmbedComponent, {
    props: { node: { attrs: { url, title: 'Tour' } } } as any,
    global: { plugins: [...defaultPlugins()] },
    attachTo: document.body
  })
}

describe('EmbedComponent', () => {
  it('asks before it loads something from another website', async () => {
    const wrapper = getWrapper('https://youtu.be/abc')
    expect(wrapper.find('iframe').exists()).toBe(false)
    expect(wrapper.text()).toContain('YouTube')

    await wrapper.find('button').trigger('click')
    const iframe = wrapper.find('iframe')
    expect(iframe.attributes('src')).toBe('https://www.youtube-nocookie.com/embed/abc')
    expect(iframe.attributes('title')).toBe('Tour')
    expect(iframe.attributes('sandbox')).not.toContain('top-navigation')
  })
  it('moves the focus from the button to what got loaded', async () => {
    const wrapper = getWrapper('https://youtu.be/abc')
    await wrapper.find('button').trigger('click')
    await nextTick()
    expect(document.activeElement).toBe(wrapper.find('iframe').element)
  })
  it('only links to websites that may not show up in a note', () => {
    const wrapper = getWrapper('https://evil.example/video')
    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.find('a').attributes('href')).toBe('https://evil.example/video')
  })
  it('does not even link to scripts', () => {
    expect(getWrapper('javascript:alert(1)').find('a').exists()).toBe(false)
  })
})
