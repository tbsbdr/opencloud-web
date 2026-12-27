import { mock } from 'vitest-mock-extended'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { defaultComponentMocks, defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import FolderContents from '../../../src/components/FolderContents.vue'
import PageLink from '../../../src/components/PageLink.vue'
import { useFolderMeta } from '../../../src/composables/useFolderMeta'
import { useSubpages } from '../../../src/composables/useSubpages'
import type { FolderMeta } from '../../../src/helpers/folderMeta'

vi.mock('../../../src/composables/useFolderMeta')
vi.mock('../../../src/composables/useSubpages')

const space = mock<SpaceResource>({ id: 'space', driveAlias: 'personal/a' })

function getItem(name: string, isFolder = false) {
  const extension = name.split('.').pop()
  return { id: name, fileId: name, name, extension, isFolder, path: `/wiki/${name}` } as Resource
}

describe('FolderContents', () => {
  beforeEach(() => localStorage.clear())

  it('lists the contents in their manual order, without what is not a page', () => {
    const { wrapper } = getWrapper({
      resources: ['a.ocnote', '.pages.json', '_index.ocnote', 'b.pdf', 'c.md'].map((n) =>
        getItem(n)
      ),
      meta: { order: ['c.md', 'a.ocnote'], pages: { 'a.ocnote': { icon: '🚀' } } }
    })
    expect(wrapper.findAll('li').map((item) => item.text())).toEqual(['c', '🚀 a', 'b.pdf'])
  })
  it('opens folders and pages', () => {
    const resources = [getItem('sub', true), getItem('a.ocnote')]
    const { wrapper } = getWrapper({ resources })
    const [folder, page] = wrapper.findAllComponents(PageLink)
    expect((folder.vm as any).location.query.pageId).toBeUndefined()
    expect((page.vm as any).location.query.pageId).toBe('a.ocnote')
  })
  it('remembers the view', async () => {
    const resources = [getItem('a.ocnote')]
    const { wrapper } = getWrapper({ resources })
    await wrapper.find('.pages-contents-table').trigger('click')
    expect(wrapper.find('table').exists()).toBe(true)
    expect(wrapper.find('.pages-contents-table').attributes('aria-pressed')).toBe('true')
    expect(getWrapper({ resources }).wrapper.find('table').exists()).toBe(true)
  })
  it('shows large folders bit by bit', async () => {
    const resources = Array.from({ length: 70 }, (_, index) => getItem(`${index}.ocnote`))
    const { wrapper } = getWrapper({ resources })
    expect(wrapper.findAll('li').length).toBe(60)
    await wrapper.find('.pages-contents-more').trigger('click')
    expect(wrapper.findAll('li').length).toBe(70)
    expect(wrapper.find('.pages-contents-more').exists()).toBe(false)
  })
  it('adds a page for who can write', async () => {
    expect(getWrapper().wrapper.find('.pages-contents-add').exists()).toBe(false)
    const { wrapper, addSubpage, folder } = getWrapper({ canUpload: true })
    await wrapper.find('.pages-contents-add').trigger('click')
    expect(addSubpage).toHaveBeenCalledWith(space, folder)
  })
})

function getWrapper({
  resources = [],
  meta = { order: [], pages: {} },
  canUpload = false
}: { resources?: Resource[]; meta?: FolderMeta; canUpload?: boolean } = {}) {
  vi.mocked(useFolderMeta).mockReturnValue({
    getMeta: () => meta,
    loadMeta: vi.fn(() => Promise.resolve()),
    updateMeta: vi.fn(),
    moveMeta: vi.fn()
  })
  const addSubpage = vi.fn(() => Promise.resolve())
  vi.mocked(useSubpages).mockReturnValue({
    ...mock<ReturnType<typeof useSubpages>>(),
    addSubpage
  })
  const folder = { ...getItem('wiki', true), path: '/wiki', canUpload: () => canUpload } as Resource
  const mocks = defaultComponentMocks()
  const wrapper = mount(FolderContents, {
    props: { space, folder, resources },
    global: {
      plugins: defaultPlugins(),
      mocks,
      provide: mocks,
      stubs: { RouterLink: { template: '<a><slot /></a>' }, ResourceIcon: true }
    }
  })
  return { wrapper, addSubpage, folder }
}
