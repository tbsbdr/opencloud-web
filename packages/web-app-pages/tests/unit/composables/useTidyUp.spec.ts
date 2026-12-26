import { mock } from 'vitest-mock-extended'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useMessages } from '@opencloud-eu/web-pkg'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useFolderMeta } from '../../../src/composables/useFolderMeta'
import { useMovePage } from '../../../src/composables/useMovePage'
import { usePageFiles } from '../../../src/composables/usePageFiles'
import { useTidyUp } from '../../../src/composables/useTidyUp'
import type { TidyUpChange } from '../../../src/helpers/tidyUp'

vi.mock('../../../src/composables/useFolderMeta')
vi.mock('../../../src/composables/useMovePage')
vi.mock('../../../src/composables/usePageFiles', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePageFiles: vi.fn()
}))

const space = { id: 's' } as SpaceResource
const getResource = (path: string) =>
  ({ id: path, fileId: path, name: path.split('/').pop(), path }) as Resource
const invoices = getResource('/w/Invoices')
const trips = getResource('/w/Trips')
const createChange = (name: string, folder: Resource | null = null): TidyUpChange => ({
  resource: getResource(`/w/${name}`),
  name,
  folder,
  folderPath: folder?.path ?? trips.path,
  becomesShared: false
})

describe('useTidyUp', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  it('moves files one by one and creates each folder once', async () => {
    const { applyChanges, moveToFolder, webdav, showResult } = setup()
    const changes = [createChange('a.pdf', invoices), createChange('b.pdf'), createChange('c.pdf')]
    await applyChanges(space, changes)
    expect(webdav.createFolder).toHaveBeenCalledExactlyOnceWith(space, { path: '/w/Trips' })
    expect(moveToFolder.mock.calls.map(([, { name }, { path }]) => [name, path])).toEqual([
      ['a.pdf', '/w/Invoices'],
      ['b.pdf', '/w/Trips'],
      ['c.pdf', '/w/Trips']
    ])
    expect(showResult).toHaveBeenCalledExactlyOnceWith('3 files are tidied up', expect.anything())
  })
  it('goes on if a folder can not be created', async () => {
    const { applyChanges, webdav, showResult } = setup()
    webdav.createFolder.mockRejectedValue(new Error('403'))
    const changes = [createChange('b.pdf'), createChange('c.pdf'), createChange('a.pdf', invoices)]
    await applyChanges(space, changes)
    expect(webdav.createFolder).toHaveBeenCalledTimes(1)
    expect(useMessages().showErrorMessage).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ title: '2 files could not be changed' })
    )
    expect(showResult.mock.calls[0][0]).toBe('1 file is tidied up')
  })
  it('offers no undo if nothing changed', async () => {
    const { applyChanges, moveToFolder, showResult } = setup()
    // the open page could not be saved
    moveToFolder.mockResolvedValue(null)
    await applyChanges(space, [createChange('a.pdf', invoices)])
    expect(useMessages().showErrorMessage).toHaveBeenCalledTimes(1)
    expect(showResult).not.toHaveBeenCalled()
  })
  describe('undo', () => {
    it('brings the files back and removes the new folder', async () => {
      const { applyChanges, undo, moveToFolder, moveMeta, webdav } = setup()
      await applyChanges(space, [createChange('b.pdf')])
      webdav.listFiles.mockResolvedValue({
        resource: trips,
        children: [getResource('/w/Trips/.pages.json')]
      })
      await undo()
      expect(moveToFolder.mock.lastCall[2].path).toBe('/w')
      expect(moveToFolder.mock.lastCall[3]).toBe('b.pdf')
      expect(webdav.deleteFile).toHaveBeenCalledExactlyOnceWith(space, trips)
      // the icons are in it until then
      expect(moveMeta.mock.invocationCallOrder[0]).toBeLessThan(
        webdav.deleteFile.mock.invocationCallOrder[0]
      )
    })
    it('keeps the new folder if there is something else in it', async () => {
      const { applyChanges, undo, webdav } = setup()
      await applyChanges(space, [createChange('b.pdf')])
      webdav.listFiles.mockResolvedValue({
        resource: trips,
        children: [getResource('/w/Trips/new.pdf')]
      })
      await undo()
      expect(webdav.deleteFile).not.toHaveBeenCalled()
    })
    it('brings back the others if one fails', async () => {
      const { applyChanges, undo, moveToFolder } = setup()
      await applyChanges(space, [createChange('a.pdf', invoices), createChange('b.pdf', invoices)])
      moveToFolder.mockClear().mockRejectedValueOnce(new Error('404'))
      await expect(undo()).rejects.toThrow('404')
      expect(moveToFolder).toHaveBeenCalledTimes(2)
    })
  })
})

function setup() {
  const moveMeta = vi.fn().mockResolvedValue(undefined)
  vi.mocked(useFolderMeta).mockReturnValue(mock<ReturnType<typeof useFolderMeta>>({ moveMeta }))
  const moveToFolder = vi.fn<ReturnType<typeof useMovePage>['moveToFolder']>(
    (_space, page, folder, name) =>
      Promise.resolve({ ...page, name, path: `${folder.path}/${name}` } as Resource)
  )
  const showResult = vi.fn<ReturnType<typeof useMovePage>['showResult']>()
  vi.mocked(useMovePage).mockReturnValue(
    mock<ReturnType<typeof useMovePage>>({
      getFolderOf: () => getResource('/w'),
      moveToFolder,
      showResult
    })
  )
  vi.mocked(usePageFiles).mockReturnValue(mock<ReturnType<typeof usePageFiles>>())
  const mocks = defaultComponentMocks()
  const webdav = vi.mocked(mocks.$clientService.webdav)
  webdav.createFolder.mockResolvedValue(trips)
  webdav.getFileInfo.mockResolvedValue(getResource('/w/Trips/b.pdf'))
  let result: ReturnType<typeof useTidyUp>
  getComposableWrapper(
    () => {
      result = useTidyUp()
    },
    { mocks, provide: mocks }
  )
  const undo = () => showResult.mock.calls[0][1]()
  return { ...result, undo, moveMeta, moveToFolder, showResult, webdav }
}
