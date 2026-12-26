import { mock } from 'vitest-mock-extended'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useMessages } from '@opencloud-eu/web-pkg'
import {
  defaultComponentMocks,
  getComposableWrapper,
  type RouteLocation
} from '@opencloud-eu/web-test-helpers'
import { useFolderMeta } from '../../../src/composables/useFolderMeta'
import { useOpenPage } from '../../../src/composables/useOpenPage'
import { usePageFiles } from '../../../src/composables/usePageFiles'
import { useSubpages } from '../../../src/composables/useSubpages'

vi.mock('../../../src/composables/useFolderMeta')
vi.mock('../../../src/composables/usePageFiles')

const space = {
  id: 'space-1',
  getDriveAliasAndItem: ({ path }: Resource) => `personal/admin${path}`
} as SpaceResource
const note = { id: 'n', fileId: 'n', name: 'Trip.ocnote', path: '/a/Trip.ocnote' } as Resource
const page = { id: 'p', fileId: 'p', name: 'p.md', path: '/a/p.md' } as Resource
const folder = { id: 'f', fileId: 'f', name: 'Trip', path: '/a/Trip', isFolder: true } as Resource
const created = {
  id: 'new',
  fileId: 'new',
  name: 'Untitled.ocnote',
  path: '/a/Trip/Untitled.ocnote',
  parentFolderId: 'f'
} as Resource

describe('useSubpages', () => {
  afterEach(() => {
    useOpenPage().openPage.value = null
  })

  it.each([
    { name: 'a note', resource: note, canUpload: true, expected: true },
    { name: 'a note in a read-only folder', resource: note, canUpload: false, expected: false },
    {
      name: 'a locked note',
      resource: { ...note, locked: true },
      canUpload: true,
      expected: false
    },
    { name: 'Markdown', resource: page, canUpload: true, expected: false },
    {
      name: 'a folder',
      resource: { ...folder, canUpload: () => true },
      canUpload: false,
      expected: true
    },
    {
      name: 'a read-only folder',
      resource: { ...folder, canUpload: () => false },
      canUpload: true,
      expected: false
    }
  ])('allows subpages for $name: $expected', ({ resource, canUpload, expected }) => {
    const parent = { canUpload: () => canUpload } as unknown as Resource
    expect(setup().canHaveSubpages({ resource: resource as Resource, parent })).toBe(expected)
  })
  it.each([
    { name: 'folder', parent: folder, turns: 0 },
    { name: 'note, which becomes a folder', parent: note, turns: 1 }
  ])('creates a page below a $name', async ({ parent, turns }) => {
    const { addSubpage, files, router } = setup()
    await addSubpage(space, parent)
    expect(files.turnIntoFolder).toHaveBeenCalledTimes(turns)
    expect(files.createPage).toHaveBeenCalledWith(space, '/a/Trip')
    expect(router.push).toHaveBeenCalledTimes(1)
  })
  it('inserts a page next to another one', async () => {
    const { insertPage, updateMeta, router } = setup()
    await insertPage(space, page, 'before', ['n', 'p'])
    const meta = { order: [] as string[], pages: {} }
    updateMeta.mock.calls[0][2](meta)
    expect(meta.order).toEqual(['n', 'new', 'p'])
    expect(router.push).toHaveBeenCalledTimes(1)
  })
  it('opens an inserted page also without its place', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { insertPage, updateMeta, router } = setup()
    updateMeta.mockRejectedValue(new Error())
    await insertPage(space, page, 'after', [])
    expect(useMessages().showErrorMessage).toHaveBeenCalledTimes(1)
    expect(router.push).toHaveBeenCalledTimes(1)
  })
  it('changes nothing if the open page can not be saved', async () => {
    useOpenPage().openPage.value = {
      app: null,
      comments: null,
      ai: null,
      save: () => Promise.resolve(false)
    }
    const { addSubpage, nestPage, files } = setup()
    await addSubpage(space, note)
    expect(await nestPage(space, page, note)).toBe(false)
    expect(files.turnIntoFolder).not.toHaveBeenCalled()
    expect(files.createPage).not.toHaveBeenCalled()
  })
  it('moves a page below a note', async () => {
    const { nestPage, files, router } = setup()
    expect(await nestPage(space, page, note)).toBe(true)
    expect(files.movePage).toHaveBeenCalledWith(space, page, folder)
    expect(router.replace).not.toHaveBeenCalled()
  })
  it.each([
    { name: 'target', pageId: 'n', query: { fileId: 'f' } },
    { name: 'moved page', pageId: 'p', query: { fileId: 'f', pageId: 'p' } }
  ])('keeps the $name open', async ({ pageId, query }) => {
    const { nestPage, router } = setup({ pageId })
    await nestPage(space, page, note)
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ query }))
  })
  it('follows the open folder', async () => {
    const moved = { ...folder, id: 'm', fileId: 'm', storageId: 's', path: '/a/Old' } as Resource
    const { nestPage, files, router } = setup({
      pageId: 'x',
      currentFolder: { ...moved, fileId: 'below', path: '/a/Old/below' }
    })
    files.movePage.mockResolvedValue({ ...moved, path: '/a/Trip/Old' })
    await nestPage(space, moved, note)
    const location = vi.mocked(router.replace).mock.calls[0][0] as any
    expect(location.params.driveAliasAndItem).toBe('personal/admin/a/Trip/Old/below')
    expect(location.query).toEqual({ fileId: 'below', pageId: 'x' })
  })
  it('tells when it failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { nestPage, files } = setup()
    files.turnIntoFolder.mockRejectedValue(new Error())
    expect(await nestPage(space, page, note)).toBe(false)
    expect(files.movePage).not.toHaveBeenCalled()
    expect(useMessages().showErrorMessage).toHaveBeenCalledTimes(1)
  })
})

function setup({ pageId, currentFolder }: { pageId?: string; currentFolder?: Resource } = {}) {
  const updateMeta = vi.fn().mockResolvedValue(undefined)
  vi.mocked(useFolderMeta).mockReturnValue(mock<ReturnType<typeof useFolderMeta>>({ updateMeta }))
  const files = mock<ReturnType<typeof usePageFiles>>()
  files.createPage.mockResolvedValue(created)
  files.turnIntoFolder.mockResolvedValue(folder as any)
  files.movePage.mockResolvedValue({ ...page, path: '/a/Trip/p.md', parentFolderId: 'f' })
  vi.mocked(usePageFiles).mockReturnValue(files)
  const mocks = defaultComponentMocks({
    currentRoute: {
      name: 'files-spaces-generic',
      query: pageId ? { pageId } : {}
    } as unknown as RouteLocation
  })
  let result: ReturnType<typeof useSubpages>
  getComposableWrapper(
    () => {
      result = useSubpages()
    },
    {
      mocks,
      provide: mocks,
      pluginOptions: { piniaOptions: { resourcesStore: { currentFolder } } }
    }
  )
  return { ...result, files, updateMeta, router: mocks.$router }
}
