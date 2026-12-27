import { mock } from 'vitest-mock-extended'
import { ref, unref } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { getVaultClaim, useMessages, useModals, type VaultClaim } from '@opencloud-eu/web-pkg'
import { defaultComponentMocks, defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import CoverPicker from '../../../src/components/CoverPicker.vue'
import PageDecoration from '../../../src/components/PageDecoration.vue'
import { useFolderMeta } from '../../../src/composables/useFolderMeta'
import type { FolderMeta } from '../../../src/helpers/folderMeta'

vi.mock('@opencloud-eu/web-pkg', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  getVaultClaim: vi.fn()
}))
vi.mock('../../../src/composables/useFolderMeta')

const space = mock<SpaceResource>({ id: 'space' })
const note = { id: 'note', fileId: 'note', name: 'a.ocnote', path: '/wiki/a.ocnote' } as Resource

function getFolder(path: string, permissions: { canUpload?: boolean; canRename?: boolean } = {}) {
  return {
    id: 'folder',
    fileId: 'folder',
    path,
    isFolder: true,
    canUpload: () => !!permissions.canUpload,
    canRename: () => !!permissions.canRename
  } as unknown as Resource
}

describe('PageDecoration', () => {
  it('shows the icon that is stored in the folder of the page', () => {
    const { wrapper, loadMeta, getMeta } = getWrapper({ pages: { note: { icon: '🚀' } } })
    expect(wrapper.find('.pages-icon').text()).toBe('🚀')
    expect(loadMeta).toHaveBeenCalledWith(space, '/wiki')
    expect(getMeta).toHaveBeenCalledWith('space', '/wiki')
  })
  it.each([
    { name: 'the folder above for a folder', path: '/wiki/sub', expected: '/wiki' },
    { name: 'the root itself', path: '/', expected: '/' }
  ])('looks in $name', ({ path, expected }) => {
    const folder = getFolder(path)
    const { loadMeta } = getWrapper({ resource: folder, folder })
    expect(loadMeta).toHaveBeenCalledWith(space, expected)
  })
  it('loads once for all pages of a folder', async () => {
    const { wrapper, loadMeta } = getWrapper()
    await wrapper.setProps({ resource: { ...note, fileId: 'b', path: '/wiki/b.ocnote' } })
    expect(loadMeta).toHaveBeenCalledTimes(1)
  })

  describe('permissions', () => {
    it.each([
      { resource: note, folder: getFolder('/wiki', { canUpload: true }), expected: true },
      { resource: note, folder: getFolder('/wiki', { canRename: true }), expected: false },
      { resource: getFolder('/wiki', { canRename: true }), expected: true },
      { resource: getFolder('/wiki', { canUpload: true }), expected: false },
      { resource: getFolder('/', { canUpload: true }), expected: true }
    ])('lets who can write to the place of the icon change it %#', (options) => {
      const { resource, folder = resource, expected } = options
      const { wrapper } = getWrapper({ resource, folder })
      expect(wrapper.find('.pages-choose-icon').exists()).toBe(expected)
    })
  })

  it('stores the chosen icon', async () => {
    const { wrapper, meta } = getWrapper()
    await wrapper.find('.pages-choose-icon').trigger('click')
    const [modal] = vi.mocked(useModals().dispatchModal).mock.lastCall
    await modal.onConfirm('🌍')
    expect(unref(meta).pages).toEqual({ note: { icon: '🌍' } })
  })
  it('removes the icon', async () => {
    const { wrapper, meta } = getWrapper({ pages: { note: { icon: '🚀' } } })
    await wrapper.find('.pages-remove-icon').trigger('click')
    expect(unref(meta).pages).toEqual({})
    expect(wrapper.find('.pages-icon').exists()).toBe(false)
  })
  it('shows a color as cover', () => {
    const { wrapper } = getWrapper({ pages: { note: { cover: 'color:#cfe6f1' } } })
    expect(wrapper.find('.pages-cover').attributes('style')).toContain('background-color')
  })
  it('stores the chosen cover next to the icon', async () => {
    const { wrapper, meta } = getWrapper({ pages: { note: { icon: '🚀' } } })
    await wrapper.findComponent(CoverPicker).vm.$emit('change', 'color:#cfe6f1')
    expect(unref(meta).pages.note).toEqual({ icon: '🚀', cover: 'color:#cfe6f1' })
  })
  it('takes no image for a page in a vault, it would not be encrypted', () => {
    vi.mocked(getVaultClaim).mockReturnValueOnce({} as VaultClaim)
    const { wrapper } = getWrapper()
    expect(wrapper.findComponent(CoverPicker).props('canUpload')).toBe(false)
    expect(getWrapper().wrapper.findComponent(CoverPicker).props('canUpload')).toBe(true)
  })
  it('tells when it could not be stored', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { wrapper, updateMeta } = getWrapper({ pages: { note: { icon: '🚀' } } })
    updateMeta.mockRejectedValue(new Error())
    await wrapper.find('.pages-remove-icon').trigger('click')
    await vi.waitFor(() => expect(useMessages().showErrorMessage).toHaveBeenCalled())
  })
})

function getWrapper({
  pages = {},
  resource = note,
  folder = getFolder('/wiki', { canUpload: true })
}: { pages?: FolderMeta['pages']; resource?: Resource; folder?: Resource } = {}) {
  const meta = ref<FolderMeta>({ order: [], pages })
  const getMeta = vi.fn(() => unref(meta))
  const loadMeta = vi.fn(() => Promise.resolve())
  const updateMeta = vi.fn((_space, _path, change: (meta: FolderMeta) => void) => {
    change(unref(meta))
    return Promise.resolve()
  })
  vi.mocked(useFolderMeta).mockReturnValue({ getMeta, loadMeta, updateMeta, moveMeta: vi.fn() })
  const mocks = defaultComponentMocks()
  const wrapper = mount(PageDecoration, {
    props: { space, resource, folder },
    global: { plugins: defaultPlugins(), mocks, provide: mocks }
  })
  return { wrapper, meta, getMeta, loadMeta, updateMeta }
}
