import { mock } from 'vitest-mock-extended'
import { HttpError, type Resource, type SpaceResource } from '@opencloud-eu/web-client'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useCreateLinkedNote } from '../../../../src/composables/fileLinks/useCreateLinkedNote'
import { useMessages, useResourcesStore } from '../../../../src/composables/piniaStores'

describe('useCreateLinkedNote', () => {
  it('creates an empty note next to the text', async () => {
    const { createLinkedNote, webdav, note, resourcesStore } = getWrapper()
    expect(await createLinkedNote('Plan')).toBe(note)
    expect(webdav.putFileContents.mock.calls[0][1]).toEqual({
      path: '/Projects/Plan.ocnote',
      overwrite: false
    })
    expect(resourcesStore.upsertResource).toHaveBeenCalledWith(note)
  })
  it('does not list it in another folder', async () => {
    const { createLinkedNote, resourcesStore } = getWrapper({ currentFolderId: 'other' })
    await createLinkedNote('Plan')
    expect(resourcesStore.upsertResource).not.toHaveBeenCalled()
  })
  it('takes the note that has the name already', async () => {
    const { createLinkedNote, webdav } = getWrapper()
    const existing = mock<Resource>()
    webdav.putFileContents.mockRejectedValue(new HttpError('', undefined, 412))
    webdav.getFileInfo.mockResolvedValue(existing)
    expect(await createLinkedNote('Plan')).toBe(existing)
  })
  it.each(['a/b', '..\\b'])('refuses the name %s', async (name) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { createLinkedNote, webdav } = getWrapper()
    expect(await createLinkedNote(name)).toBeNull()
    expect(webdav.putFileContents).not.toHaveBeenCalled()
    expect(useMessages().showErrorMessage).toHaveBeenCalled()
  })
  it('tells if it fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { createLinkedNote, webdav } = getWrapper()
    webdav.putFileContents.mockRejectedValue(new HttpError('', undefined, 403))
    expect(await createLinkedNote('Plan')).toBeNull()
    expect(useMessages().showErrorMessage).toHaveBeenCalled()
  })
  it('has no place next to a text that is shared on its own', () => {
    expect(getWrapper().canCreateNote()).toBe(true)
    expect(getWrapper({ path: '/', driveType: 'share' }).canCreateNote()).toBe(false)
  })
})

function getWrapper({
  path = '/Projects/Text.ocnote',
  driveType = 'project',
  currentFolderId = 'folder'
} = {}) {
  const mocks = defaultComponentMocks()
  const { webdav } = mocks.$clientService
  const note = mock<Resource>({ parentFolderId: 'folder' })
  webdav.putFileContents.mockResolvedValue(note)
  let result: ReturnType<typeof useCreateLinkedNote>
  let resourcesStore: ReturnType<typeof useResourcesStore>
  getComposableWrapper(
    () => {
      result = useCreateLinkedNote({
        space: () => mock<SpaceResource>({ driveType }),
        resource: () => mock<Resource>({ path })
      })
      resourcesStore = useResourcesStore()
    },
    {
      mocks,
      provide: mocks,
      pluginOptions: {
        piniaOptions: { resourcesStore: { currentFolder: mock<Resource>({ id: currentFolderId }) } }
      }
    }
  )
  return { ...result, webdav, note, resourcesStore }
}
