import { flushPromises } from '@vue/test-utils'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import type { GetFileContentsResponse } from '@opencloud-eu/web-client/webdav'
import { defaultComponentMocks, defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import { useGetResourceContext } from '../../../../src/composables'
import CellPreview from '../../../../src/editor/components/CellPreview.vue'
import { createWorkbook } from '../helpers/office/createWorkbook'

vi.mock('../../../../src/composables/resources/useGetResourceContext')
vi.mock('@opencloud-eu/design-system/composables', async (importOriginal) => {
  const { ref } = await import('vue')
  return {
    ...(await importOriginal<object>()),
    useIsVisible: ({ onVisibleCallback }: { onVisibleCallback: () => void }) => {
      onVisibleCallback()
      return { isVisible: ref(true) }
    }
  }
})

describe('CellPreview', () => {
  it('shows the cells', async () => {
    const { wrapper } = await getWrapper()
    expect(wrapper.find('caption').text()).toBe('Plan & Co')
    expect(wrapper.findAll('td').map((cell) => cell.text())).toEqual(['1', '<b>'])
  })
  it('loads the file only once for another range', async () => {
    const { wrapper, webdav } = await getWrapper()
    await wrapper.setProps({ range: 'B1:B1' })
    await vi.waitFor(() => expect(wrapper.findAll('td')).toHaveLength(1))
    expect(webdav.getFileContents).toHaveBeenCalledTimes(1)
  })
  it('tells if there are more cells than it shows', async () => {
    const { wrapper } = await getWrapper({ range: 'A1:B500' })
    expect(wrapper.text()).toContain('Not all of these cells are shown')
  })
  it('lets the author pick the cells', async () => {
    const { wrapper } = await getWrapper()
    const input = wrapper.find('input')
    await input.setValue('nonsense')
    expect(wrapper.emitted('update:range')).toBeUndefined()
    await vi.waitFor(() => expect(wrapper.text()).toContain('Enter a range like'))
    await input.setValue('A1:B2')
    expect(wrapper.emitted('update:range')).toEqual([['A1:B2']])
  })
  it('shows readers no input', async () => {
    const { wrapper } = await getWrapper({ isEditable: false })
    expect(wrapper.find('input').exists()).toBe(false)
  })
  it.each([
    { name: 'the file is too big', options: { size: 30 * 1024 * 1024 } },
    { name: 'nobody is signed in', options: { isSignedIn: false } },
    { name: 'the note has no valid range', options: { range: 'nonsense' } }
  ])('tells that there is nothing to see if $name', async ({ options }) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { wrapper, webdav } = await getWrapper(options)
    expect(wrapper.text()).toContain('could not be loaded')
    expect(webdav.getFileContents).not.toHaveBeenCalled()
  })
})

async function getWrapper({
  isEditable = true,
  isSignedIn = true,
  range = '',
  size = 10
}: { isEditable?: boolean; range?: string; isSignedIn?: boolean; size?: number } = {}) {
  vi.mocked(useGetResourceContext).mockReturnValue({
    getResourceContext: () =>
      Promise.resolve({
        space: {} as SpaceResource,
        path: '/a.xlsx',
        resource: { size } as Resource
      })
  } as unknown as ReturnType<typeof useGetResourceContext>)
  const mocks = defaultComponentMocks()
  const webdav = vi.mocked(mocks.$clientService.webdav)
  const body = await createWorkbook(
    '<worksheet><c r="A1"><v>1</v></c><c r="B1" t="str"><v>&lt;b&gt;</v></c></worksheet>'
  )
  webdav.getFileContents.mockResolvedValue({ body } as GetFileContentsResponse)
  const wrapper = mount(CellPreview, {
    props: { fileId: 'x', range, isEditable },
    global: {
      plugins: defaultPlugins({
        piniaOptions: { authState: { userContextReady: isSignedIn } }
      }),
      mocks,
      provide: mocks
    }
  })
  await flushPromises()
  await vi.waitFor(() => expect(wrapper.find('table, p').exists()).toBe(true))
  return { wrapper, webdav }
}
