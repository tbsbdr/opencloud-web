import { useGettext } from 'vue3-gettext'
import {
  dirname,
  isShareSpaceResource,
  Resource,
  SpaceResource,
  urlJoin
} from '@opencloud-eu/web-client'
import {
  isSameResource,
  publishResourcesChanged,
  renameResource as renameResourceHelper
} from '../../helpers/resource'
import { createFileRouteOptions } from '../../helpers/router'
import { useClientService } from '../clientService'
import { useMessages, useResourcesStore, useVaultStore } from '../piniaStores'
import { useRouter } from '../router'

/** Renames a file or folder, everything that shows it follows. */
export function useRenameResource() {
  const { showErrorMessage } = useMessages()
  const router = useRouter()
  const { $gettext } = useGettext()
  const clientService = useClientService()
  const resourcesStore = useResourcesStore()
  const { setCurrentFolder, upsertResource } = resourcesStore
  const vaultStore = useVaultStore()

  /** Tells the user if it fails. */
  async function renameResource(space: SpaceResource, resource: Resource, newName: string) {
    if (newName === resource.name) {
      return
    }

    let currentFolder = resourcesStore.currentFolder
    // the list updates the resource in place
    const oldPath = resource.path

    try {
      const newPath = urlJoin(dirname(oldPath), newName)

      await clientService.webdav.moveFiles(space, resource, space, {
        path: newPath
      })

      // Unlocked engines of a renamed vault root - or of vaults inside a renamed
      // folder - are filed under and rooted at the old path. Move them so those
      // vaults stay unlocked under the new path (no-op when none is unlocked).
      vaultStore.moveEngine(space.id, oldPath, newPath)

      const isCurrentFolder = isSameResource(resource, currentFolder)

      if (isShareSpaceResource(space) && resource.isReceivedShare()) {
        space.rename(newName)

        if (isCurrentFolder) {
          currentFolder = { ...currentFolder } as Resource
          currentFolder.name = newName
          setCurrentFolder(currentFolder)
          return router.push(
            createFileRouteOptions(space, {
              path: '',
              fileId: resource.fileId
            })
          )
        }

        const sharedResource = { ...resource }
        sharedResource.name = newName
        upsertResource(sharedResource)
        return
      }

      if (isCurrentFolder) {
        currentFolder = { ...currentFolder } as Resource
        renameResourceHelper(space, currentFolder, newPath)
        setCurrentFolder(currentFolder)
        publishResourcesChanged({ kind: 'renamed', space, resource: currentFolder, oldPath })
        return router.push(
          createFileRouteOptions(space, {
            path: newPath,
            fileId: resource.fileId
          })
        )
      }
      const fileResource = { ...resource } as Resource
      renameResourceHelper(space, fileResource, newPath)
      upsertResource(fileResource)
      publishResourcesChanged({ kind: 'renamed', space, resource: fileResource, oldPath })
    } catch (error) {
      console.error(error)
      let title = $gettext('Failed to rename »%{file}« to »%{newName}«', {
        file: resource.name,
        newName
      })
      if (error.statusCode === 423) {
        title = $gettext('Failed to rename »%{file}« to »%{newName}« - the file is locked', {
          file: resource.name,
          newName
        })
      }
      showErrorMessage({ title, errors: [error] })
    }
  }

  return { renameResource }
}
