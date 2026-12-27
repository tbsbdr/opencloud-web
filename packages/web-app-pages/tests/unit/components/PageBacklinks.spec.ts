import { flushPromises, RouterLinkStub } from '@vue/test-utils'
import { mock } from 'vitest-mock-extended'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useGetMatchingSpace, useSearch } from '@opencloud-eu/web-pkg'
import { defaultComponentMocks, defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import PageBacklinks from '../../../src/components/PageBacklinks.vue'
import PageLink from '../../../src/components/PageLink.vue'

vi.mock('@opencloud-eu/web-pkg', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  useGetMatchingSpace: vi.fn(),
  useSearch: vi.fn()
}))

const space = mock<SpaceResource>({ id: 'space', name: 'Team', driveAlias: 'project/team' })
const pageId = 'a$b!1111-2222-3333'
const folderId = 'a$b!4444-5555-6666'

function getPage(path: string, id = path) {
  const name = path.split('/').pop()
  const extension = name.split('.').pop()
  const parentFolderId = `${id}-parent`
  return { id, fileId: id, name, extension, path, isFolder: false, parentFolderId } as Resource
}

describe('PageBacklinks', () => {
  it('finds raw and encoded links to the page and its folder with one search', async () => {
    const { search } = await getWrapper({ targetIds: [pageId, folderId] })
    expect(search).toHaveBeenCalledOnce()
    expect(search.mock.calls[0][0]).toBe('content:"2222-3333" OR content:"5555-6666"')
  })
  it('lists pages, and folders instead of their index file', async () => {
    const { wrapper } = await getWrapper({
      found: ['/a.ocnote', '/sub/_index.ocnote', '/_index.md'].map((path) => getPage(path))
    })
    const links = wrapper.findAllComponents(PageLink)
    expect(links.map((link) => link.text())).toEqual(['a', 'sub', 'Team'])
    const { location } = links[1].vm as any
    expect(location.query.fileId).toBe('/sub/_index.ocnote-parent')
    expect(location.query.pageId).toBeUndefined()
  })
  it('leaves out the page itself and what is no page', async () => {
    const { wrapper } = await getWrapper({
      found: [getPage('/self.ocnote', pageId), getPage('/x.pdf'), getPage('/.pages.json')]
    })
    expect(wrapper.find('section').exists()).toBe(false)
  })
  it('does not ask a server that only searches names', async () => {
    const { search } = await getWrapper({ hasFullTextSearch: false })
    expect(search).not.toHaveBeenCalled()
  })
  it('ignores the result for a page the user already left', async () => {
    const { wrapper, search } = await getWrapper()
    let resolve: (result: unknown) => void
    search.mockReturnValueOnce(new Promise((r) => (resolve = r)))
    await wrapper.setProps({ targetIds: [folderId] })
    await wrapper.setProps({ targetIds: ['a$b!7777-8888'] })
    resolve({ values: [{ id: '1', data: getPage('/old.md') }] })
    await flushPromises()
    expect(wrapper.find('section').exists()).toBe(false)
  })
})

async function getWrapper({
  targetIds = [pageId],
  found = [] as Resource[],
  hasFullTextSearch = true
} = {}) {
  const search = vi.fn().mockResolvedValue({ values: found.map((data) => ({ id: data.id, data })) })
  vi.mocked(useSearch).mockReturnValue(mock<ReturnType<typeof useSearch>>({ search }))
  vi.mocked(useGetMatchingSpace).mockReturnValue(
    mock<ReturnType<typeof useGetMatchingSpace>>({ getMatchingSpace: () => space })
  )
  const mocks = defaultComponentMocks()
  const wrapper = mount(PageBacklinks, {
    props: { targetIds },
    global: {
      plugins: defaultPlugins({
        piniaOptions: {
          capabilityState: {
            capabilities: { search: { property: { content: { enabled: hasFullTextSearch } } } }
          }
        }
      }),
      mocks,
      provide: mocks,
      stubs: { ResourceIcon: true, RouterLink: RouterLinkStub }
    }
  })
  await flushPromises()
  return { wrapper, search }
}
