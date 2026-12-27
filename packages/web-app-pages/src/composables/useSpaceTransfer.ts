import { useGettext } from 'vue3-gettext'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  publishResourcesChanged,
  publishTransferFinished,
  TransferType,
  useClientService
} from '@opencloud-eu/web-pkg'
import { getFileById } from '../helpers/fileById'
import { getFolderPath, usePageFiles } from './usePageFiles'

export interface SpaceTransfer {
  space: SpaceResource
  page: Resource
  targetSpace: SpaceResource
  copy: Resource
}

/**
 * Brings a page into another space. Files can't be moved between spaces, so it gets copied and
 * the original goes to the trash. The copy has another id.
 */
export function useSpaceTransfer() {
  const { $gettext } = useGettext()
  const { webdav } = useClientService()
  const { showResource, hideResource } = usePageFiles()

  /** Something else as soon as anybody changes the page. */
  async function getVersion(space: SpaceResource, { path }: Resource) {
    return (await webdav.getFileInfo(space, { path })).etag
  }

  /**
   * Opens the new place and removes the page from the old one, unless somebody wrote something until
   * then: nobody would find that again.
   */
  async function leaveOldPlace(
    { space, page, version }: { space: SpaceResource; page: Resource; version: string },
    follow: () => Promise<boolean>,
    remove: () => Promise<unknown>
  ) {
    if (!(await follow()) || (await getVersion(space, page)) !== version) {
      throw new Error(
        $gettext('The page changed while it was copied. It is in both places now, please compare.')
      )
    }
    try {
      await remove()
    } catch (error) {
      throw new Error(
        $gettext('The page could not be removed from its old place. It is in both places now.'),
        { cause: error }
      )
    }
  }

  /**
   * `follow` gets called when everything is there, before the original goes. It resolves to false if
   * the user stays where they are.
   */
  async function transfer(
    {
      space,
      page,
      targetSpace,
      path
    }: { space: SpaceResource; page: Resource; targetSpace: SpaceResource; path: string },
    follow: (copy: Resource) => Promise<boolean>
  ): Promise<SpaceTransfer> {
    const version = await getVersion(space, page)
    await webdav.copyFiles(space, { path: page.path }, targetSpace, { path })
    const result: SpaceTransfer = {
      space,
      page,
      targetSpace,
      copy: { path } as Resource
    }
    try {
      result.copy = await webdav.getFileInfo(targetSpace, { path })
      // somebody wrote in it meanwhile, the copy would miss that
      if ((await getVersion(space, page)) !== version) {
        throw new Error($gettext('The page changed meanwhile. Please try again.'))
      }
    } catch (error) {
      await webdav.deleteFile(targetSpace, { path }).catch(console.error)
      throw error
    }
    try {
      await leaveOldPlace(
        { space, page, version },
        () => follow(result.copy),
        () => webdav.deleteFile(space, { path: page.path })
      )
    } catch (error) {
      showResource(targetSpace, result.copy)
      throw error
    }
    publishTransfer(result)
    return result
  }

  // the trees and the view show both changes
  function publishTransfer({ space, page, targetSpace, copy }: SpaceTransfer) {
    publishTransferFinished({
      transferData: [
        {
          resource: page,
          sourceSpace: space,
          targetSpace,
          targetFolder: {
            id: copy.parentFolderId,
            storageId: copy.storageId,
            path: getFolderPath(copy),
            isFolder: true
          } as Resource,
          path: copy.path,
          overwrite: false,
          transferType: TransferType.COPY
        }
      ],
      successful: [copy]
    })
    publishResourcesChanged({ kind: 'deleted', space, resources: [page] })
    hideResource(page)
    showResource(targetSpace, copy)
  }

  /**
   * Takes the original out of the trash, so its id, links and versions are back as well. What got
   * written into the copy meanwhile comes along.
   */
  async function undoTransfer(result: SpaceTransfer, follow: (page: Resource) => Promise<boolean>) {
    const { space, page, targetSpace, copy } = result
    // it could have got another name
    const current = await getFileById(webdav, targetSpace, copy.fileId)
    const { path: originalPath, id } = page
    await webdav.restoreFile(
      space,
      { id: id.includes('!') ? id.split('!')[1] : id },
      { path: originalPath }
    )
    if (current.etag !== copy.etag) {
      const { body } = await webdav.getFileContents(
        targetSpace,
        { path: current.path },
        { responseType: 'arraybuffer' }
      )
      await webdav.putFileContents(space, { path: originalPath, content: body, overwrite: true })
    }
    const restored = await webdav.getFileInfo(space, { path: originalPath })
    showResource(space, restored)
    await leaveOldPlace(
      { space: targetSpace, page: current, version: current.etag },
      () => follow(restored),
      () => webdav.deleteFile(targetSpace, { path: current.path })
    )
    publishResourcesChanged({ kind: 'deleted', space: targetSpace, resources: [current] })
    hideResource(current)
  }

  return { transfer, undoTransfer }
}
