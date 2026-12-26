import { unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import { dirname, isSpaceResource, Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  type NavTreeNode,
  useMessages,
  useResourcesStore,
  useRouter,
  useUserStore
} from '@opencloud-eu/web-pkg'
import { arrangePage, PagePosition } from '../helpers/folderMeta'
import { addNewPage } from '../helpers/newPages'
import {
  createFolderLocation,
  createPageLocation,
  isNoteName,
  isPageInRoute,
  pageIdQueryName
} from '../helpers/pages'
import { isPathAtOrBelow, rebasePath } from '../helpers/path'
import { useFolderMeta } from './useFolderMeta'
import { useOpenPage } from './useOpenPage'
import { usePageFiles } from './usePageFiles'

/** Puts pages next to and below other pages. A note that gets its first subpage becomes a folder. */
export function useSubpages() {
  const { $gettext } = useGettext()
  const router = useRouter()
  const userStore = useUserStore()
  const resourcesStore = useResourcesStore()
  const { showErrorMessage } = useMessages()
  const { openPage } = useOpenPage()
  const { updateMeta } = useFolderMeta()
  const { createPage, turnIntoFolder, movePage } = usePageFiles()

  /** Markdown and other formats can't, the page of a folder is a note. */
  function canHaveSubpages({ resource, parent }: Pick<NavTreeNode, 'resource' | 'parent'>) {
    if (resource.isFolder || isSpaceResource(resource)) {
      return resource.canUpload?.({ user: userStore.user }) === true
    }
    return (
      isNoteName(resource.name) &&
      !resource.locked &&
      parent?.canUpload?.({ user: userStore.user }) === true
    )
  }

  // the open page writes to its old path as long as it has changes. it tells itself if that fails.
  async function saveOpenPage() {
    return (await unref(openPage)?.save()) ?? true
  }

  function showError(title: string, error: Error) {
    console.error(error)
    showErrorMessage({ title, errors: [error] })
  }

  /** Leaves the open page for a new one, which `create` resolves. Tells if that fails. */
  async function createAndOpen(space: SpaceResource, create: () => Promise<Resource>) {
    try {
      if (await saveOpenPage()) {
        const page = await create()
        addNewPage(userStore.user.id, {
          fileId: page.fileId,
          spaceId: space.id,
          needsPlace: false
        })
        await router.push(createPageLocation(space, page))
      }
    } catch (error) {
      showError($gettext('Page could not be created'), error)
    }
  }

  /** Creates a page below a folder or note and opens it. */
  function addSubpage(space: SpaceResource, parent: Resource) {
    return createAndOpen(space, async () => {
      const isFolder = parent.isFolder || isSpaceResource(parent)
      const folder = isFolder ? parent : await turnIntoFolder(space, parent)
      return createPage(space, folder.path || '/')
    })
  }

  /** Creates a page next to another one and opens it. */
  function insertPage(
    space: SpaceResource,
    target: Resource,
    position: PagePosition,
    shownIds: string[]
  ) {
    return createAndOpen(space, async () => {
      const folderPath = dirname(target.path) || '/'
      const page = await createPage(space, folderPath)
      try {
        const move = { id: page.fileId, targetId: target.fileId, position }
        await updateMeta(space, folderPath, (meta) => arrangePage(meta, move, shownIds))
      } catch (error) {
        // the page is there anyway
        showError($gettext('Failed to save the order'), error)
      }
      return page
    })
  }

  function isOpen(page: Resource) {
    return isPageInRoute(unref(router.currentRoute), page)
  }

  /** Moves a page or folder below a note that has no subpages so far. Resolves to false if not. */
  async function nestPage(space: SpaceResource, resource: Resource, target: Resource) {
    try {
      if (!(await saveOpenPage())) {
        return false
      }
      const { currentFolder } = resourcesStore
      const isOpenBelow =
        resource.isFolder &&
        currentFolder?.storageId === resource.storageId &&
        isPathAtOrBelow(currentFolder.path, resource.path)
      const wasOpen = isOpen(resource)

      const folder = await turnIntoFolder(space, target)
      if (isOpen(target)) {
        await router.replace(createFolderLocation(space, folder))
      }
      const moved = await movePage(space, resource, folder)

      // what is open stays open
      if (wasOpen) {
        await router.replace(createPageLocation(space, moved))
      } else if (isOpenBelow) {
        const path = rebasePath(currentFolder.path, resource.path, moved.path)
        const { fileId } = currentFolder
        const location = createFolderLocation(space, { fileId, path })
        const pageId = unref(router.currentRoute).query[pageIdQueryName]
        await router.replace({
          ...location,
          query: { ...location.query, ...(pageId && { [pageIdQueryName]: pageId }) }
        })
      }
      return true
    } catch (error) {
      showError($gettext('Page could not be moved'), error)
      return false
    }
  }

  return { canHaveSubpages, createAndOpen, addSubpage, insertPage, nestPage }
}
