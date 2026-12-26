import { defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import ResourceIcon from '../../../../src/components/FilesList/ResourceIcon.vue'
import FileCardComponent from '../../../../src/editor/components/FileCardComponent.vue'

vi.mock('@tiptap/vue-3', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  NodeViewWrapper: { template: '<div><slot /></div>' }
}))

function getWrapper(attrs: Record<string, unknown>) {
  return mount(FileCardComponent, {
    props: { node: { attrs } } as any,
    global: { plugins: [...defaultPlugins()] }
  })
}

describe('FileCardComponent', () => {
  it('opens the file', () => {
    const wrapper = getWrapper({ name: 'plan.pdf', href: 'https://cloud.example/f/c' })
    expect(wrapper.find('a').attributes('href')).toBe('https://cloud.example/f/c')
    expect(wrapper.find('a').text()).toBe('plan.pdf')
    expect(wrapper.findComponent(ResourceIcon).props('resource')).toMatchObject({
      extension: 'pdf'
    })
  })
  it('only shows the name if there is nothing safe to open', () => {
    const wrapper = getWrapper({ name: 'plan.pdf', href: 'javascript:alert(1)' })
    expect(wrapper.find('a').exists()).toBe(false)
    expect(wrapper.text()).toBe('plan.pdf')
  })
})
