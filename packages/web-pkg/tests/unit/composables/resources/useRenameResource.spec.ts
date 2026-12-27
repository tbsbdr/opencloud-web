import { mockDeep } from 'vitest-mock-extended'
import type { Mock } from 'vitest'
import { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import {
  eventBus,
  resourcesChangedEventTopic,
  useMessages,
  useRenameResource,
  useResourcesStore,
  useVaultStore
} from '../../../../src'

const currentFolder = {
  id: '1',
  name: 'folder',
  path: '/folder'
}

describe('useRenameResource', () => {
  it('should call the rename action on a resource in the file list', async () => {
    const { instance, mocks } = getWrapper()
    const { space } = mocks
    const resource = { id: '2', path: '/folder', webDavPath: '/files/admin/folder' }
    await instance.renameResource(space, resource, 'new name')

    const { upsertResource } = useResourcesStore()
    expect(upsertResource).toHaveBeenCalledTimes(1)
  })

  it('should call the rename action on the current folder', async () => {
    const { instance, mocks } = getWrapper()
    const { space } = mocks
    await instance.renameResource(space, currentFolder, 'new name')

    const { upsertResource } = useResourcesStore()
    expect(upsertResource).toHaveBeenCalledTimes(1)
  })

  it('hands clear-text source and target path to moveFiles inside a vault', async () => {
    const { instance, mocks } = getWrapper()
    const { space, $clientService: clientService } = mocks
    const resource = {
      id: '2',
      path: '/my.vault/report.txt',
      webDavPath: '/files/admin/my.vault/report.txt',
      storageId: 'space-1'
    }
    await instance.renameResource(space, resource, 'renamed.txt')

    expect(clientService.webdav.moveFiles).toHaveBeenCalledWith(
      space,
      expect.objectContaining({ path: '/my.vault/report.txt' }),
      space,
      { path: '/my.vault/renamed.txt' }
    )
  })

  it('moves unlocked vault engines from the old path to the new one', async () => {
    const { instance, mocks } = getWrapper()
    const { space } = mocks
    // a plain folder may hold vaults too, so not only vault roots qualify
    await instance.renameResource(space, currentFolder, 'new name')

    const { moveEngine } = useVaultStore()
    expect(moveEngine).toHaveBeenCalledWith(space.id, '/folder', '/new name')
  })

  describe('reports own renames', () => {
    let listener: Mock<(event: unknown) => void>
    let token: string
    beforeEach(() => {
      listener = vi.fn()
      token = eventBus.subscribe(resourcesChangedEventTopic, listener)
    })
    afterEach(() => {
      eventBus.unsubscribe(resourcesChangedEventTopic, token)
    })

    it('of a resource outside the current folder, e.g. out of search results', async () => {
      const { instance, mocks } = getWrapper()
      const resource = { id: '2', path: '/a/folder', isFolder: true } as Resource
      await instance.renameResource(mocks.space, resource, 'renamed')

      expect(listener).toHaveBeenCalledWith({
        kind: 'renamed',
        space: mocks.space,
        resource: expect.objectContaining({ id: '2', name: 'renamed', path: '/a/renamed' }),
        oldPath: '/a/folder'
      })
    })
    it('with the old path, also when the list updates the resource object in place', async () => {
      const { instance, mocks } = getWrapper()
      const resource = { id: '2', path: '/a/folder', isFolder: true } as Resource
      // like the resources store, which assigns the update to the resource it lists
      vi.mocked(useResourcesStore().upsertResource).mockImplementation((updated) => {
        Object.assign(resource, updated)
      })
      await instance.renameResource(mocks.space, resource, 'renamed')

      expect(resource.path).toBe('/a/renamed')
      expect(listener).toHaveBeenCalledWith(expect.objectContaining({ oldPath: '/a/folder' }))
    })
    it('of the current folder once, e.g. via the breadcrumb, and starts the redirect', async () => {
      const { instance, mocks } = getWrapper()
      const folder = { ...currentFolder, isFolder: true } as Resource
      useResourcesStore().currentFolder = folder
      await instance.renameResource(mocks.space, folder, 'renamed')

      expect(listener).toHaveBeenCalledExactlyOnceWith({
        kind: 'renamed',
        space: mocks.space,
        resource: expect.objectContaining({ id: '1', name: 'renamed', path: '/renamed' }),
        oldPath: '/folder'
      })
      expect(useMessages().showErrorMessage).not.toHaveBeenCalled()
      expect(mocks.$router.push).toHaveBeenCalledOnce()
    })
    it('not of a failed rename', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const { instance, mocks } = getWrapper()
      mocks.$clientService.webdav.moveFiles.mockRejectedValueOnce(new Error())
      await instance.renameResource(mocks.space, currentFolder, 'renamed')
      expect(listener).not.toHaveBeenCalled()
    })
  })

  it('should handle errors properly', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    const { instance, mocks } = getWrapper()
    const { space, $clientService: clientService } = mocks
    clientService.webdav.moveFiles.mockRejectedValueOnce(new Error())

    await instance.renameResource(space, currentFolder, 'new name')
    const { showErrorMessage } = useMessages()
    expect(showErrorMessage).toHaveBeenCalledTimes(1)
  })
})

function getWrapper() {
  const mocks = {
    ...defaultComponentMocks(),
    space: mockDeep<SpaceResource>({ webDavPath: 'irrelevant' })
  }
  let instance: ReturnType<typeof useRenameResource>
  getComposableWrapper(
    () => {
      instance = useRenameResource()
    },
    { mocks, provide: mocks }
  )
  return { instance, mocks }
}
