import { useGettext } from 'vue3-gettext'
import {
  dirname,
  extractNameWithoutExtension,
  isShareSpaceResource,
  Resource,
  SpaceResource,
  urlJoin
} from '@opencloud-eu/web-client'
import {
  publishTransferFinished,
  resolveFileNameDuplicate,
  TransferType,
  useClientService,
  useResourcesStore
} from '@opencloud-eu/web-pkg'
import { indexFileNames } from '../helpers/pages'
import { normalizePath } from '../helpers/path'
import { useFolderMeta } from './useFolderMeta'
import { getSafeFileName } from './usePageTitle'
import { useTreeRefresh } from './useTreeRefresh'

const pageExtension = 'ocnote'

/** Where a file lies, `/` for the root. */
export function getFolderPath({ path }: Resource) {
  return dirname(path) || '/'
}

/** Creates and moves the files behind pages. Everything throws if it fails. */
export function usePageFiles() {
  const { $gettext } = useGettext()
  const { webdav } = useClientService()
  const resourcesStore = useResourcesStore()
  const { updateMeta } = useFolderMeta()
  const { refreshTrees } = useTreeRefresh()

  function listInOpenFolder(space: SpaceResource, resource: Resource) {
    if (isShareSpaceResource(space)) {
      resource.remoteItemId = space.id
    }
    const { currentFolder } = resourcesStore
    if (
      currentFolder?.storageId === resource.storageId &&
      normalizePath(currentFolder.path) === normalizePath(getFolderPath(resource))
    ) {
      resourcesStore.upsertResource(resource)
    }
  }

  // the view and the trees show what got created
  function showResource(space: SpaceResource, resource: Resource) {
    listInOpenFolder(space, resource)
    refreshTrees(space, getFolderPath(resource))
  }

  function hideResource({ id }: Resource) {
    const listed = resourcesStore.resources.filter((resource) => resource.id === id)
    if (listed.length) {
      resourcesStore.removeResources(listed)
    }
  }

  /** The name, numbered if there is one like it in the folder already. */
  async function getFreeName(space: SpaceResource, folderPath: string, name: string) {
    const { children } = await webdav.listFiles(space, { path: folderPath })
    const extension = name.includes('.') ? name.split('.').pop() : ''
    return children.some((child) => child.name === name)
      ? resolveFileNameDuplicate(name, extension, children)
      : name
  }

  /** Creates a file, numbered if there is one with that name already. */
  async function createFile(
    space: SpaceResource,
    folderPath: string,
    name: string,
    content: string | ArrayBuffer
  ) {
    const file = await webdav.putFileContents(space, {
      path: urlJoin(folderPath, await getFreeName(space, folderPath, name)),
      content,
      overwrite: false
    })
    showResource(space, file)
    return file
  }

  /** Creates a page, an empty one if there is no content for it yet. */
  function createPage(
    space: SpaceResource,
    folderPath: string,
    { title = '', content = '' }: { title?: string; content?: string } = {}
  ) {
    const name = getSafeFileName(title) || $gettext('Untitled')
    return createFile(space, folderPath, `${name}.${pageExtension}`, content)
  }

  /** Stores a file of the device next to the pages of a folder. */
  async function addFile(space: SpaceResource, folderPath: string, file: File) {
    return createFile(space, folderPath, file.name, await file.arrayBuffer())
  }

  /**
   * A page that gets subpages becomes a folder: `X.ocnote` turns into `X/_index.ocnote`. The page
   * keeps its file id, and with it its versions and shares.
   */
  async function turnIntoFolder(space: SpaceResource, page: Resource) {
    const parentPath = getFolderPath(page)
    // fails if there is something with that name, so nothing gets mixed up
    const folder = await webdav.createFolder(space, {
      path: urlJoin(parentPath, extractNameWithoutExtension(page))
    })
    try {
      await webdav.moveFiles(space, page, space, { path: urlJoin(folder.path, indexFileNames[0]) })
    } catch (error) {
      // it is empty, nobody asked for it without the page
      await webdav.deleteFile(space, folder).catch(console.error)
      throw error
    }
    hideResource(page)
    try {
      // the folder takes the place and the icon of the page
      await updateMeta(space, parentPath, (meta) => {
        meta.order = meta.order.map((id) => (id === page.fileId ? folder.fileId : id))
        if (meta.pages[page.fileId]) {
          meta.pages[folder.fileId] = meta.pages[page.fileId]
          delete meta.pages[page.fileId]
        }
      })
    } catch (error) {
      // only the place and the icon are lost
      console.error(error)
    }
    showResource(space, folder)
    return folder
  }

  /** Moves a page or folder into another folder of the same space. */
  async function movePage(
    space: SpaceResource,
    page: Resource,
    targetFolder: Resource,
    name = page.name
  ) {
    const path = urlJoin(targetFolder.path, name)
    await webdav.moveFiles(space, page, space, { path })
    hideResource(page)
    // the trees and the icons follow
    publishTransferFinished({
      transferData: [
        {
          resource: page,
          sourceSpace: space,
          targetSpace: space,
          targetFolder,
          path,
          overwrite: false,
          transferType: TransferType.MOVE
        }
      ],
      successful: [{ ...page, name, path }]
    })
    const moved = await webdav.getFileInfo(space, { path })
    listInOpenFolder(space, moved)
    return moved
  }

  return {
    getFreeName,
    createPage,
    addFile,
    turnIntoFolder,
    movePage,
    showResource,
    hideResource
  }
}
