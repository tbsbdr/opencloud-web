import { mock } from 'vitest-mock-extended'
import { ref } from 'vue'
import type { NavigationFailure } from 'vue-router'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useMessages } from '@opencloud-eu/web-pkg'
import {
  defaultComponentMocks,
  getComposableWrapper,
  type RouteLocation
} from '@opencloud-eu/web-test-helpers'
import { useMovePage } from '../../../src/composables/useMovePage'
import { type OpenPage, useOpenPage } from '../../../src/composables/useOpenPage'
import { usePageFiles } from '../../../src/composables/usePageFiles'
import { useSpaceTransfer } from '../../../src/composables/useSpaceTransfer'
import { addNewPage, getNewPages } from '../../../src/helpers/newPages'
import type { Place } from '../../../src/helpers/places'

vi.mock('../../../src/composables/usePageFiles', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePageFiles: vi.fn()
}))
vi.mock('../../../src/composables/useSpaceTransfer')

const getDriveAliasAndItem = ({ path }: Resource) => `x${path}`
const space = { id: 's', name: 'Own', getDriveAliasAndItem } as unknown as SpaceResource
const team = { id: 't', name: 'Team', getDriveAliasAndItem } as unknown as SpaceResource
const page = {
  id: 'p',
  fileId: 'p',
  name: 'Trip.ocnote',
  extension: 'ocnote',
  path: '/a/Trip.ocnote',
  parentFolderId: 'a',
  canRename: () => true,
  canBeDeleted: () => true
} as Resource
const folder = { id: 'b', path: '/b', isFolder: true } as Resource
const moved = { ...page, path: '/b/Trip.ocnote', parentFolderId: 'b' } as Resource
const createPlace = (target: SpaceResource): Place => ({
  space: target,
  spaceName: target.name,
  folder,
  pages: [],
  isShared: false
})

describe('useMovePage', () => {
  afterEach(() => {
    useOpenPage().openPage.value = null
  })

  it.each([
    { name: 'a page', resource: {}, expected: true },
    { name: 'the page of a folder', resource: { name: '_index.ocnote' }, expected: false },
    { name: 'a folder', resource: { isFolder: true }, expected: false },
    { name: 'a page in a vault', resource: { isInVault: true }, expected: false },
    { name: 'a locked page', resource: { locked: true }, expected: false },
    { name: 'a page nobody may delete', resource: { canBeDeleted: () => false }, expected: false }
  ])('can move $name: $expected', ({ resource, expected }) => {
    expect(setup().canMove({ ...page, ...resource } as Resource)).toBe(expected)
  })
  it('moves within the space, keeps the page open and takes it back', async () => {
    const { movePageTo, files, router } = setup({ pageId: 'p' })
    expect(await movePageTo(space, page, createPlace(space))).toEqual(moved)
    expect(files.movePage).toHaveBeenCalledExactlyOnceWith(space, page, folder, 'free.ocnote')
    expect(router.replace).toHaveBeenCalledTimes(1)

    await undo()
    expect(files.movePage).toHaveBeenLastCalledWith(
      space,
      moved,
      expect.objectContaining({ id: 'a', path: '/a' }),
      'free.ocnote'
    )
    expect(files.getFreeName).toHaveBeenLastCalledWith(space, '/a', 'Trip.ocnote')
  })
  it('takes a page back that got another name', async () => {
    const { movePageTo, files, webdav } = setup()
    await movePageTo(space, page, createPlace(space))
    const renamed = { ...moved, path: '/b/Tour.ocnote' } as Resource
    webdav.getFileInfo.mockResolvedValue(renamed)
    await undo()
    expect(webdav.getFileInfo).toHaveBeenCalledWith(space, { path: '', fileId: moved.fileId })
    expect(files.movePage.mock.lastCall[1]).toEqual(renamed)
  })
  it.each([{ hasFailed: false }, { hasFailed: true }])(
    'lets nobody type until it is done, failed: $hasFailed',
    async ({ hasFailed }) => {
      const setEditable = vi.fn()
      const textEditor = { editor: ref({ setEditable, isDestroyed: false }), readonly: ref(false) }
      useOpenPage().openPage.value = {
        app: { editor: textEditor },
        save: () => Promise.resolve(true)
      } as unknown as OpenPage
      const { movePageTo, files } = setup({ pageId: 'p' })
      files.movePage.mockImplementation(() => {
        expect(setEditable.mock.calls).toEqual([[false, false]])
        return hasFailed ? Promise.reject(new Error()) : Promise.resolve(moved)
      })
      await movePageTo(space, page, createPlace(space)).catch((): null => null)
      expect(files.movePage).toHaveBeenCalledTimes(1)
      expect(setEditable).toHaveBeenLastCalledWith(true, false)
    }
  )
  it('tells the transfer whether the user followed', async () => {
    const { movePageTo, transfer, router } = setup({ pageId: 'p' })
    await movePageTo(space, page, createPlace(team))
    const [, follow] = transfer.mock.calls[0]
    expect(await follow(moved)).toBe(true)
    vi.mocked(router.replace).mockResolvedValue({ type: 4 } as NavigationFailure)
    expect(await follow(moved)).toBe(false)
  })
  it('still knows a new page after it went to another space', async () => {
    addNewPage('1', { fileId: 'p', spaceId: 's', needsPlace: true })
    const { movePageTo, transfer } = setup({ pageId: 'p' })
    await movePageTo(space, page, createPlace(team))
    const [, follow] = transfer.mock.calls[0]
    await follow({ ...moved, fileId: 'c' } as Resource)
    expect(getNewPages('1')).toEqual([{ fileId: 'c', spaceId: team.id, needsPlace: false }])
    localStorage.clear()
  })
  it('only renames without a place', async () => {
    const { movePageTo, files } = setup()
    await movePageTo(space, page, null, 'Tour.ocnote')
    expect(files.getFreeName).toHaveBeenCalledWith(space, '/a', 'Tour.ocnote')
  })
  it('does nothing if the page is there already', async () => {
    const { movePageTo, files } = setup()
    expect(await movePageTo(space, page, null)).toBe(page)
    expect(files.movePage).not.toHaveBeenCalled()
    expect(useMessages().showMessage).not.toHaveBeenCalled()
  })
  it('brings a page into another space and back', async () => {
    const { movePageTo, transfer, undoTransfer, files } = setup()
    await movePageTo(space, page, createPlace(team))
    expect(transfer).toHaveBeenCalledExactlyOnceWith(
      { space, page, targetSpace: team, path: '/b/free.ocnote' },
      expect.any(Function)
    )
    expect(files.movePage).not.toHaveBeenCalled()
    await undo()
    expect(undoTransfer).toHaveBeenCalledTimes(1)
  })
  it.each([{ target: space }, { target: team }])(
    'stays if the open page can not be saved, to $target.name',
    async ({ target }) => {
      const save = vi.fn().mockResolvedValue(false)
      useOpenPage().openPage.value = { app: null, comments: null, ai: null, save }
      const { movePageTo, transfer, files } = setup({ pageId: 'p' })
      expect(await movePageTo(space, page, createPlace(target))).toBe(null)
      expect(files.movePage).not.toHaveBeenCalled()
      expect(transfer).not.toHaveBeenCalled()
    }
  )
  it('tells if the way back failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { movePageTo, undoTransfer } = setup()
    undoTransfer.mockRejectedValue(new Error())
    await movePageTo(space, page, createPlace(team))
    await undo()
    expect(useMessages().showErrorMessage).toHaveBeenCalledTimes(1)
  })
})

function undo() {
  const { actions } = vi.mocked(useMessages().showMessage).mock.calls[0][0]
  return actions[0].handler()
}

function setup({ pageId }: { pageId?: string } = {}) {
  const files = mock<ReturnType<typeof usePageFiles>>()
  files.getFreeName.mockResolvedValue('free.ocnote')
  files.movePage.mockResolvedValue(moved)
  vi.mocked(usePageFiles).mockReturnValue(files)
  const transfers = mock<ReturnType<typeof useSpaceTransfer>>()
  transfers.transfer.mockResolvedValue({
    space,
    page,
    targetSpace: team,
    copy: { ...moved, id: 'c', fileId: 'c' } as Resource,
    extras: []
  })
  vi.mocked(useSpaceTransfer).mockReturnValue(transfers)
  const mocks = defaultComponentMocks({
    currentRoute: { query: pageId ? { pageId } : {} } as unknown as RouteLocation
  })
  const webdav = vi.mocked(mocks.$clientService.webdav)
  webdav.getFileInfo.mockResolvedValue(moved)
  let result: ReturnType<typeof useMovePage>
  getComposableWrapper(
    () => {
      result = useMovePage()
    },
    { mocks, provide: mocks }
  )
  return { ...result, files, ...transfers, router: mocks.$router, webdav }
}
