import { mock } from 'vitest-mock-extended'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { eventBus, transferFinishedEventTopic, useResourcesStore } from '@opencloud-eu/web-pkg'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import type { FolderMeta } from '../../../src/helpers/folderMeta'
import { useFolderMeta } from '../../../src/composables/useFolderMeta'
import { usePageFiles } from '../../../src/composables/usePageFiles'
import { useTreeRefresh } from '../../../src/composables/useTreeRefresh'

vi.mock('../../../src/composables/useFolderMeta')

const space = { id: 'space', driveType: 'personal' } as SpaceResource
const note = getResource('n', '/a/Trip.ocnote')
const folder = getResource('f', '/a/Trip', true)

describe('usePageFiles', () => {
  describe('createPage', () => {
    it.each([
      { names: [], expected: '/a/Untitled.ocnote' },
      { names: ['Untitled.ocnote'], expected: '/a/Untitled (1).ocnote' }
    ])('creates $expected and never overwrites', async ({ names, expected }) => {
      const { createPage, webdav, refreshFolder } = setup()
      webdav.listFiles.mockResolvedValue({
        resource: folder,
        children: names.map((name) => getResource(name, `/a/${name}`))
      })
      webdav.putFileContents.mockResolvedValue(getResource('new', expected))
      await createPage(space, '/a')
      expect(webdav.putFileContents).toHaveBeenCalledWith(space, {
        path: expected,
        content: '',
        overwrite: false
      })
      expect(useResourcesStore().upsertResource).toHaveBeenCalledTimes(1)
      expect(refreshFolder).toHaveBeenCalledWith(space, '/a')
    })
  })
  it('adds files under a free name', async () => {
    const { addFile, webdav } = setup()
    const children = [getResource('x', '/a/plan.pdf')]
    webdav.listFiles.mockResolvedValue({ resource: folder, children })
    webdav.putFileContents.mockResolvedValue(getResource('new', '/a/plan (1).pdf'))
    await addFile(space, '/a', new File(['content'], 'plan.pdf'))
    const { path, content, overwrite } = webdav.putFileContents.mock.calls[0][1]
    expect(path).toBe('/a/plan (1).pdf')
    expect(new TextDecoder().decode(content as ArrayBuffer)).toBe('content')
    expect(overwrite).toBe(false)
  })
  describe('turnIntoFolder', () => {
    it('moves the note into a folder with its name', async () => {
      const { turnIntoFolder, webdav, updateMeta } = setup()
      expect(await turnIntoFolder(space, note)).toEqual(folder)
      expect(webdav.createFolder).toHaveBeenCalledWith(space, { path: '/a/Trip' })
      expect(webdav.moveFiles).toHaveBeenCalledWith(space, note, space, {
        path: '/a/Trip/_index.ocnote'
      })

      const meta: FolderMeta = { order: ['x', 'n', 'y'], pages: { n: { icon: '🚀' } } }
      updateMeta.mock.calls[0][2](meta)
      expect(meta).toEqual({ order: ['x', 'f', 'y'], pages: { f: { icon: '🚀' } } })
    })
    it('leaves no empty folder behind if the note can not be moved', async () => {
      const { turnIntoFolder, webdav, updateMeta } = setup()
      webdav.moveFiles.mockRejectedValue(new Error('locked'))
      webdav.deleteFile.mockResolvedValue(undefined)
      await expect(turnIntoFolder(space, note)).rejects.toThrow('locked')
      expect(webdav.deleteFile).toHaveBeenCalledWith(space, folder)
      expect(updateMeta).not.toHaveBeenCalled()
    })
    it('changes nothing if there is something with that name', async () => {
      const { turnIntoFolder, webdav } = setup()
      webdav.createFolder.mockRejectedValue(new Error('exists'))
      await expect(turnIntoFolder(space, note)).rejects.toThrow('exists')
      expect(webdav.moveFiles).not.toHaveBeenCalled()
      expect(webdav.deleteFile).not.toHaveBeenCalled()
    })
    it('does not fail when only the place gets lost', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const { turnIntoFolder, updateMeta } = setup()
      updateMeta.mockRejectedValue(new Error())
      expect(await turnIntoFolder(space, note)).toEqual(folder)
    })
  })
  it('tells everybody about a moved page', async () => {
    const { movePage, webdav } = setup()
    const onTransfer = vi.fn()
    const token = eventBus.subscribe(transferFinishedEventTopic, onTransfer)
    const page = getResource('p', '/p.md')
    webdav.getFileInfo.mockResolvedValue(getResource('p', '/a/Trip/p.md'))

    expect((await movePage(space, page, folder)).path).toBe('/a/Trip/p.md')
    expect(onTransfer.mock.calls[0][0].transferData[0]).toMatchObject({
      resource: page,
      targetFolder: folder,
      path: '/a/Trip/p.md'
    })
    eventBus.unsubscribe(transferFinishedEventTopic, token)
  })
})

function getResource(id: string, path: string, isFolder = false) {
  const name = path.split('/').pop()
  const extension = isFolder ? '' : name.split('.').pop()
  return { id, fileId: id, name, extension, path, isFolder, storageId: 's' } as Resource
}

function setup() {
  const updateMeta = vi.fn().mockResolvedValue(undefined)
  vi.mocked(useFolderMeta).mockReturnValue(mock<ReturnType<typeof useFolderMeta>>({ updateMeta }))
  const mocks = defaultComponentMocks()
  const { webdav } = mocks.$clientService
  webdav.createFolder.mockResolvedValue(folder as any)
  const refreshFolder = vi.fn()
  let result: ReturnType<typeof usePageFiles>
  getComposableWrapper(
    () => {
      useTreeRefresh().registerTree({ refreshFolder })
      result = usePageFiles()
    },
    {
      mocks,
      provide: mocks,
      pluginOptions: {
        piniaOptions: {
          resourcesStore: { currentFolder: { path: '/a', storageId: 's' } as Resource }
        }
      }
    }
  )
  return { ...result, webdav, updateMeta, refreshFolder }
}
