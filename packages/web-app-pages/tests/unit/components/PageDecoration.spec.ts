import { mock } from 'vitest-mock-extended'
import { ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useMessages, useModals } from '@opencloud-eu/web-pkg'
import {
  type NoteProperties,
  type TextEditorInstance,
  useTextEditor
} from '@opencloud-eu/web-pkg/editor'
import {
  defaultComponentMocks,
  defaultPlugins,
  getComposableWrapper,
  mount
} from '@opencloud-eu/web-test-helpers'
import CoverPicker from '../../../src/components/CoverPicker.vue'
import PageDecoration from '../../../src/components/PageDecoration.vue'
import { usePageProperties } from '../../../src/composables/usePageProperties'
import { toDataUrl } from '../../../src/helpers/import/images'

vi.mock('../../../src/helpers/import/images')

const note = { fileId: 'note', name: 'a.ocnote', path: '/a.ocnote', etag: '1' } as Resource
let spaceCount = 0

describe('PageDecoration', () => {
  it('shows icon and cover of the note', () => {
    const { wrapper } = getWrapper({ properties: { icon: '🚀', cover: 'color:#cfe6f1' } })
    expect(wrapper.find('.pages-icon').text()).toBe('🚀')
    expect(wrapper.find('.pages-cover').attributes('style')).toContain('background-color')
  })
  it('shows the stored icon until the editor is there', async () => {
    const { wrapper } = getWrapper({ hasEditor: false, storedIcon: '🚀' })
    await vi.waitFor(() => expect(wrapper.find('.pages-icon').text()).toBe('🚀'))
    expect(wrapper.find('.pages-choose-icon').exists()).toBe(false)
  })
  it.each([
    { name: 'who can only read', options: { readonly: true } },
    { name: 'Markdown', options: { contentType: 'markdown' } }
  ] as const)('changes nothing for $name', ({ options }) => {
    const { wrapper } = getWrapper(options)
    expect(wrapper.find('.pages-choose-icon').exists()).toBe(false)
  })
  it('stores the chosen icon in the note and tells everybody', async () => {
    const { wrapper, editor, getProperties } = getWrapper()
    await wrapper.find('.pages-choose-icon').trigger('click')
    const [modal] = vi.mocked(useModals().dispatchModal).mock.lastCall
    await modal.onConfirm('🌍')
    await flushPromises()
    expect(JSON.parse(editor.getContent()).properties).toEqual({ icon: '🌍' })
    expect(getProperties().icon).toBe('🌍')
  })
  it('removes the icon', async () => {
    const { wrapper, editor } = getWrapper({ properties: { icon: '🚀' } })
    await wrapper.find('.pages-remove-icon').trigger('click')
    expect(editor.properties.value).toEqual({})
    await vi.waitFor(() => expect(wrapper.find('.pages-icon').exists()).toBe(false))
  })
  it('stores the chosen cover next to the icon', async () => {
    const { wrapper, editor } = getWrapper({ properties: { icon: '🚀' } })
    await wrapper.findComponent(CoverPicker).vm.$emit('change', 'color:#cfe6f1')
    expect(editor.properties.value).toEqual({ icon: '🚀', cover: 'color:#cfe6f1' })
  })
  it('stores a small version of an image', async () => {
    vi.mocked(toDataUrl).mockResolvedValue('data:image/webp;base64,AAAA')
    const { wrapper, editor } = getWrapper()
    wrapper.findComponent(CoverPicker).vm.$emit('upload', new File(['x'], 'photo.png'))
    await flushPromises()
    expect(editor.properties.value.cover).toBe('data:image/webp;base64,AAAA')
  })
  it('tells when an image can not be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.mocked(toDataUrl).mockRejectedValue(new Error())
    const { wrapper, editor } = getWrapper()
    wrapper.findComponent(CoverPicker).vm.$emit('upload', new File(['x'], 'photo.png'))
    await flushPromises()
    expect(useMessages().showErrorMessage).toHaveBeenCalledTimes(1)
    expect(editor.properties.value).toEqual({})
  })
})

function getWrapper({
  properties = {},
  readonly = false,
  contentType = 'tiptap-json',
  hasEditor = true,
  storedIcon = ''
}: {
  properties?: NoteProperties
  readonly?: boolean
  contentType?: 'tiptap-json' | 'markdown'
  hasEditor?: boolean
  storedIcon?: string
} = {}) {
  // what is known about pages is shared, so every test has its own space
  const space = mock<SpaceResource>({ id: `space-${spaceCount++}` })
  const mocks = defaultComponentMocks()
  mocks.$clientService.webdav.getFileContents.mockResolvedValue({
    body: JSON.stringify({ properties: { icon: storedIcon } })
  })
  let editor: TextEditorInstance
  let getProperties: () => ReturnType<ReturnType<typeof usePageProperties>['getProperties']>
  getComposableWrapper(
    () => {
      const content =
        contentType === 'markdown'
          ? 'text'
          : JSON.stringify({ type: 'doc', content: [{ type: 'paragraph' }], properties })
      editor = useTextEditor({ contentType, modelValue: ref(content), readonly })
      const pageProperties = usePageProperties()
      getProperties = () => pageProperties.getProperties(space, note)
    },
    { mocks, provide: mocks }
  )
  const wrapper = mount(PageDecoration, {
    props: { space, resource: note, textEditor: hasEditor ? editor : null },
    global: { plugins: defaultPlugins(), mocks, provide: mocks }
  })
  return { wrapper, editor, getProperties }
}
