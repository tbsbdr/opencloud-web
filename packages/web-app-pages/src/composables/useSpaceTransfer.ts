import { useGettext } from 'vue3-gettext'
import { HttpError, Resource, SpaceResource, urlJoin } from '@opencloud-eu/web-client'
import {
  publishResourcesChanged,
  publishTransferFinished,
  TransferType,
  useClientService
} from '@opencloud-eu/web-pkg'
import { getCommentsFileName } from '../helpers/comments'
import { changePageMeta, getCoverFileId } from '../helpers/folderMeta'
import { getFileById } from '../helpers/fileById'
import { assetsPath, useAssetsFolder } from './useAssetsFolder'
import { useFolderMeta } from './useFolderMeta'
import { getFolderPath, usePageFiles } from './usePageFiles'

export interface SpaceTransfer {
  space: SpaceResource
  page: Resource
  targetSpace: SpaceResource
  copy: Resource
  /** paths in the target space of what came along with the page */
  extras: string[]
}

/**
 * Brings a page into another space. Files can't be moved between spaces, so it gets copied, with
 * its comments, icon and cover, and the original goes to the trash. The copy has another id.
 */
export function useSpaceTransfer() {
  const { $gettext } = useGettext()
  const { webdav } = useClientService()
  const { ensureAssetsFolder } = useAssetsFolder()
  const { getMeta, loadMeta, updateMeta } = useFolderMeta()
  const { showResource, hideResource } = usePageFiles()

  function getCommentsPath({ fileId }: Resource) {
    return urlJoin(assetsPath, getCommentsFileName(fileId))
  }

  /** Empty if there are no comments. */
  async function getCommentsEtag(space: SpaceResource, page: Resource) {
    try {
      return (await webdav.getFileInfo(space, { path: getCommentsPath(page) })).etag
    } catch (error) {
      if (error instanceof HttpError && error.statusCode === 404) {
        return ''
      }
      throw error
    }
  }

  /** Something else as soon as anybody changes the page or its comments. */
  async function getVersion(space: SpaceResource, page: Resource) {
    const [{ etag }, commentsEtag] = await Promise.all([
      webdav.getFileInfo(space, { path: page.path }),
      getCommentsEtag(space, page)
    ])
    return `${etag}:${commentsEtag}`
  }

  /** Resolves to its path in the target space, or to nothing if there are no comments. */
  async function copyComments(
    space: SpaceResource,
    page: Resource,
    targetSpace: SpaceResource,
    targetPage: Resource
  ) {
    if (!(await getCommentsEtag(space, page))) {
      return undefined
    }
    const path = getCommentsPath(targetPage)
    await ensureAssetsFolder(targetSpace)
    await webdav.copyFiles(
      space,
      { path: getCommentsPath(page) },
      targetSpace,
      { path },
      { overwrite: true }
    )
    return path
  }

  /** Resolves to the id of the image in the target space, or to nothing if it is gone. */
  async function copyCover(
    space: SpaceResource,
    coverId: string,
    targetSpace: SpaceResource,
    extras: string[]
  ) {
    const image = await getFileById(webdav, space, coverId).catch((): null => null)
    if (!image) {
      return undefined
    }
    const target = {
      path: urlJoin(assetsPath, `cover-${crypto.randomUUID()}.${image.extension}`)
    }
    await ensureAssetsFolder(targetSpace)
    await webdav.copyFiles(space, image, targetSpace, target)
    extras.push(target.path)
    return (await webdav.getFileInfo(targetSpace, target)).fileId
  }

  async function copyExtras({ space, page, targetSpace, copy, extras }: SpaceTransfer) {
    const commentsPath = await copyComments(space, page, targetSpace, copy)
    if (commentsPath) {
      extras.push(commentsPath)
    }
    const folderPath = getFolderPath(page)
    await loadMeta(space, folderPath)
    const meta = { ...getMeta(space.id, folderPath).pages[page.fileId] }
    if (!Object.keys(meta).length) {
      return
    }
    const coverId = getCoverFileId(meta.cover)
    if (coverId) {
      const id = await copyCover(space, coverId, targetSpace, extras)
      meta.cover = id ? `file:${id}` : ''
    }
    await updateMeta(targetSpace, getFolderPath(copy), (folderMeta) =>
      changePageMeta(folderMeta, copy.fileId, meta)
    )
  }

  async function removeCopy({ targetSpace, copy, extras }: SpaceTransfer) {
    await webdav.deleteFile(targetSpace, { path: copy.path })
    await Promise.allSettled(extras.map((path) => webdav.deleteFile(targetSpace, { path })))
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
      copy: { path } as Resource,
      extras: []
    }
    try {
      result.copy = await webdav.getFileInfo(targetSpace, { path })
      await copyExtras(result)
      // somebody wrote in it meanwhile, the copy would miss that
      if ((await getVersion(space, page)) !== version) {
        throw new Error($gettext('The page changed meanwhile. Please try again.'))
      }
    } catch (error) {
      await removeCopy(result).catch(console.error)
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
    const version = `${current.etag}:${await getCommentsEtag(targetSpace, copy)}`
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
    await copyComments(targetSpace, copy, space, page)
    const restored = await webdav.getFileInfo(space, { path: originalPath })
    showResource(space, restored)
    await leaveOldPlace(
      { space: targetSpace, page: current, version },
      () => follow(restored),
      () => removeCopy({ ...result, copy: current })
    )
    publishResourcesChanged({ kind: 'deleted', space: targetSpace, resources: [current] })
    hideResource(current)
  }

  return { transfer, undoTransfer }
}
