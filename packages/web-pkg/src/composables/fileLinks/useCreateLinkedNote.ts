import { useGettext } from 'vue3-gettext'
import {
  dirname,
  HttpError,
  isShareSpaceResource,
  type Resource,
  type SpaceResource,
  urlJoin
} from '@opencloud-eu/web-client'
import { useClientService } from '../clientService'
import { useExtensionRegistry, useMessages, useResourcesStore } from '../piniaStores'
import { useIsResourceNameValid } from '../resources/useIsResourceNameValid'
import { markVaultStatus } from '../../helpers/vault'

const extension = 'ocnote'

/** Creates notes next to the text that links to them. */
export function useCreateLinkedNote({
  space,
  resource
}: {
  space: () => SpaceResource
  /** the text */
  resource: () => Resource
}) {
  const { $gettext } = useGettext()
  const { webdav } = useClientService()
  const { showErrorMessage } = useMessages()
  const { isFileNameValid } = useIsResourceNameValid()
  const resourcesStore = useResourcesStore()
  const extensionRegistry = useExtensionRegistry()

  /** A text that got shared on its own has no folder. */
  function canCreateNote() {
    return !(isShareSpaceResource(space()) && resource().path === '/')
  }

  async function saveNote(name: string) {
    const path = urlJoin(dirname(resource().path), name)
    const { isValid, error } = isFileNameValid({ path, name } as Resource, name, [], space())
    if (!isValid) {
      throw new Error(error)
    }
    try {
      return await webdav.putFileContents(space(), { path, overwrite: false })
    } catch (error) {
      if (error instanceof HttpError && error.statusCode === 412) {
        // there is one with that name already
        return webdav.getFileInfo(space(), { path })
      }
      throw error
    }
  }

  function showInFolder(note: Resource) {
    if (note.parentFolderId !== resourcesStore.currentFolder?.id) {
      return
    }
    if (isShareSpaceResource(space())) {
      note.remoteItemId = space().id
    }
    markVaultStatus(extensionRegistry, space(), [note])
    resourcesStore.upsertResource(note)
  }

  /** Resolves to null if it fails, the user gets a message then. */
  async function createLinkedNote(name: string): Promise<Resource | null> {
    try {
      const note = await saveNote(`${name}.${extension}`)
      showInFolder(note)
      return note
    } catch (error) {
      console.error(error)
      showErrorMessage({ title: $gettext('Failed to create the note'), errors: [error] })
      return null
    }
  }

  return { canCreateNote, createLinkedNote }
}
