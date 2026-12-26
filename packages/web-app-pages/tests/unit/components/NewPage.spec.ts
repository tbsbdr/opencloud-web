import { flushPromises } from '@vue/test-utils'
import { HttpError, type Resource, type SpaceResource } from '@opencloud-eu/web-client'
import { useSpacesStore } from '@opencloud-eu/web-pkg'
import { defaultComponentMocks, defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import NewPage from '../../../src/components/NewPage.vue'
import { addNewPage, getNewPages } from '../../../src/helpers/newPages'

const personalSpace = {
  id: 'personal',
  driveType: 'personal',
  isOwner: () => true,
  getDriveAliasAndItem: ({ path }: Resource) => `personal/admin${path}`
} as unknown as SpaceResource
const getPage = (options: Partial<Resource> = {}) =>
  ({
    id: 'a',
    fileId: 'a',
    name: 'Untitled.ocnote',
    extension: 'ocnote',
    path: '/Untitled.ocnote',
    storageId: 's',
    size: 0,
    ...options
  }) as Resource

describe('NewPage', () => {
  beforeEach(() => localStorage.clear())

  it('creates a page in the personal space and opens it instead of itself', async () => {
    const { router, webdav } = await getWrapper()
    expect(webdav.putFileContents.mock.calls[0][1].path).toBe('/Untitled.ocnote')
    expect(getNewPages('1')).toEqual([{ fileId: 'a', spaceId: 'personal', needsPlace: true }])
    expect(router.push).not.toHaveBeenCalled()
    expect(router.replace.mock.calls[0][0]).toMatchObject({ query: { pageId: 'a' } })
  })
  it('opens the last page again if nobody wrote in it', async () => {
    const { router, webdav } = await getWrapper({ last: getPage({ fileId: 'b' }) })
    expect(webdav.putFileContents).not.toHaveBeenCalled()
    expect(router.replace.mock.calls[0][0]).toMatchObject({ query: { pageId: 'b' } })
  })
  it.each([
    { name: 'has a text', last: getPage({ size: 10 }) },
    { name: 'has a name', last: getPage({ name: 'Plan.ocnote' }) },
    { name: 'is gone', last: null }
  ])('creates another page if the last one $name', async ({ last }) => {
    const { webdav } = await getWrapper({ last })
    expect(webdav.putFileContents).toHaveBeenCalledTimes(1)
  })
  it('creates another page if the last one is open in another tab', async () => {
    const request = vi.fn((_name, _options, run) => run(null))
    vi.stubGlobal('navigator', { ...navigator, locks: { request } })
    const { webdav } = await getWrapper({ last: getPage() })
    expect(webdav.putFileContents).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })
  it('can try again if it failed', async () => {
    const { wrapper, router, webdav } = await getWrapper({ hasFailed: true })
    expect(wrapper.text()).toContain('Page could not be created')
    webdav.putFileContents.mockResolvedValue(getPage())
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(router.replace).toHaveBeenCalledTimes(1)
  })
})

async function getWrapper({
  last,
  hasFailed = false
}: { last?: Resource | null; hasFailed?: boolean } = {}) {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  if (last !== undefined) {
    addNewPage('1', { fileId: 'last', spaceId: 'personal', needsPlace: true })
  }
  const mocks = defaultComponentMocks()
  const webdav = vi.mocked(mocks.$clientService.webdav)
  webdav.listFiles.mockResolvedValue({ resource: getPage(), children: [] })
  if (last) {
    webdav.getFileInfo.mockResolvedValue(last)
  } else {
    webdav.getFileInfo.mockRejectedValue(new HttpError('', undefined, 404))
  }
  if (hasFailed) {
    webdav.putFileContents.mockRejectedValue(new Error('507'))
  } else {
    webdav.putFileContents.mockResolvedValue(getPage())
  }
  const plugins = defaultPlugins()
  useSpacesStore().spaces = [personalSpace]
  const wrapper = mount(NewPage, { global: { plugins, mocks, provide: mocks } })
  await flushPromises()
  return { wrapper, webdav, router: vi.mocked(mocks.$router) }
}
