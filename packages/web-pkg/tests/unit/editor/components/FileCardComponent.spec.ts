import { defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import ResourceIcon from '../../../../src/components/FilesList/ResourceIcon.vue'
import CellPreview from '../../../../src/editor/components/CellPreview.vue'
import FilePreview from '../../../../src/editor/components/FilePreview.vue'
import FileCardComponent from '../../../../src/editor/components/FileCardComponent.vue'

vi.mock('@tiptap/vue-3', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  NodeViewWrapper: { template: '<div><slot /></div>' }
}))

const updateAttributes = vi.fn()
function getWrapper(attrs: Record<string, unknown>, isEditable = true) {
  return mount(FileCardComponent, {
    props: {
      node: { attrs },
      editor: { isEditable },
      extension: { options: {} },
      updateAttributes
    } as any,
    global: { plugins: [...defaultPlugins()], stubs: { CellPreview: true, FilePreview: true } }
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
    const wrapper = getWrapper({ name: 'plan.pdf', href: 'javascript:alert(1)' }, false)
    expect(wrapper.find('a').exists()).toBe(false)
    expect(wrapper.text()).toBe('plan.pdf')
  })
  it('shows the content if the author wants it', async () => {
    const wrapper = getWrapper({ name: 'plan.pdf', fileId: 'a$b!c', display: 'preview' })
    expect(wrapper.findComponent(FilePreview).props('fileId')).toBe('a$b!c')
    await wrapper.find('button').trigger('click')
    expect(updateAttributes).toHaveBeenCalledWith({ display: 'card' })
  })
  it('shows cells of an Excel file and stores which', async () => {
    const attrs = { name: 'plan.XLSX', fileId: 'x', display: 'preview', range: 'A1:B2' }
    const preview = getWrapper(attrs).findComponent(CellPreview)
    expect(preview.props()).toEqual({ fileId: 'x', range: 'A1:B2', isEditable: true })
    await preview.vm.$emit('update:range', 'A1:C3')
    expect(updateAttributes).toHaveBeenLastCalledWith({ range: 'A1:C3' })
  })
})
