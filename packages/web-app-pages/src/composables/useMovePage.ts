import { unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import { Resource, SpaceResource, urlJoin } from '@opencloud-eu/web-client'
import {
  type Action,
  useClientService,
  useMessages,
  useRouter,
  useUserStore
} from '@opencloud-eu/web-pkg'
import { getFileById } from '../helpers/fileById'
import { replaceNewPage } from '../helpers/newPages'
import { createPageLocation, getPageName, isIndexFile, isPageInRoute } from '../helpers/pages'
import { getPlaceLabel, type Place } from '../helpers/places'
import { useOpenPage } from './useOpenPage'
import { getFolderPath, usePageFiles } from './usePageFiles'
import { useSpaceTransfer } from './useSpaceTransfer'

// in seconds
const undoTimeout = 10

/** Moves pages to other folders, also of other spaces, and offers to undo that. */
export function useMovePage() {
  const { $gettext } = useGettext()
  const router = useRouter()
  const { webdav } = useClientService()
  const { showMessage, showErrorMessage, removeMessage } = useMessages()
  const userStore = useUserStore()
  const { openPage } = useOpenPage()
  const { getFreeName, movePage } = usePageFiles()
  const { transfer, undoTransfer } = useSpaceTransfer()

  /** The page of a folder can't leave it, and nothing should leave a vault by accident. */
  function canMove(page: Resource) {
    return (
      !page.isFolder &&
      !isIndexFile(page) &&
      !page.isInVault &&
      !page.locked &&
      !!page.canRename?.() &&
      !!page.canBeDeleted?.()
    )
  }

  function isOpen(page: Resource) {
    return isPageInRoute(unref(router.currentRoute), page)
  }

  // the app writes to the old path as long as it has changes, it tells itself if that fails
  async function saveIfOpen(page: Resource) {
    return !isOpen(page) || ((await unref(openPage)?.save()) ?? true)
  }

  // what is open stays open
  function createFollow(from: Resource, toSpace: SpaceResource) {
    return async (to: Resource) => {
      if (!isOpen(from)) {
        return true
      }
      if (to.fileId !== from.fileId) {
        const { fileId } = to
        replaceNewPage(userStore.user?.id, from.fileId, { fileId, spaceId: toSpace.id })
      }
      // it resolves to what stopped it, e.g. text that can't be saved
      return !(await router.replace(createPageLocation(toSpace, to)))
    }
  }

  /** Nobody can type until it is done, the words would get lost with the old place. */
  async function runWhileLocked<T>(page: Resource, move: () => Promise<T>) {
    const textEditor = isOpen(page) ? unref(openPage)?.app?.editor : undefined
    const editor = unref(textEditor?.editor)
    editor?.setEditable(false, false)
    try {
      return await move()
    } finally {
      if (editor && !editor.isDestroyed) {
        editor.setEditable(!unref(textEditor.readonly), false)
      }
    }
  }

  /** Tells what happened and offers to undo it. */
  function showResult(title: string, undo: () => Promise<unknown>) {
    const undoAction: Action = {
      name: 'undo-pages',
      icon: 'arrow-go-back',
      label: () => $gettext('Undo'),
      isVisible: () => true,
      handler: async () => {
        removeMessage(message)
        try {
          await undo()
        } catch (error) {
          console.error(error)
          showErrorMessage({ title: $gettext('Failed to undo the move'), errors: [error] })
        }
      }
    }
    const message = showMessage({ title, timeout: undoTimeout, actions: [undoAction] })
  }

  /** The folder of a page, as far as it is needed to move something there. */
  function getFolderOf(page: Resource) {
    const { parentFolderId, storageId } = page
    return { id: parentFolderId, storageId, path: getFolderPath(page), isFolder: true } as Resource
  }

  async function moveInSpace(space: SpaceResource, page: Resource, folder: Resource, name: string) {
    if (!(await saveIfOpen(page))) {
      return null
    }
    if (urlJoin(folder.path, name) === page.path) {
      return page
    }
    const follow = createFollow(page, space)
    const moved = await movePage(space, page, folder, await getFreeName(space, folder.path, name))
    await follow(moved)
    return moved
  }

  /** Like `movePageTo` within a space, but the caller tells the user about it. */
  function moveToFolder(space: SpaceResource, page: Resource, folder: Resource, name: string) {
    return runWhileLocked(page, () => moveInSpace(space, page, folder, name))
  }

  /**
   * Gives a page another place or name. Resolves to where it is now, or to null if it could not be
   * saved. Throws if it could not be moved.
   */
  function movePageTo(space: SpaceResource, page: Resource, place: Place | null, name = page.name) {
    return runWhileLocked(page, () => startMove(space, page, place, name))
  }

  async function startMove(
    space: SpaceResource,
    page: Resource,
    place: Place | null,
    name: string
  ) {
    if (!place || place.space.id === space.id) {
      const moved = await moveInSpace(space, page, place?.folder ?? getFolderOf(page), name)
      if (moved && moved !== page) {
        showResult(getMovedText(moved, place), async () => {
          // it could have got another name
          const current = await getFileById(webdav, space, moved.fileId)
          await moveToFolder(space, current, getFolderOf(page), page.name)
        })
      }
      return moved
    }

    if (!(await saveIfOpen(page))) {
      return null
    }
    const { space: targetSpace, folder: target } = place
    const path = urlJoin(target.path, await getFreeName(targetSpace, target.path, name))
    const result = await transfer(
      { space, page, targetSpace, path },
      createFollow(page, targetSpace)
    )
    showResult(getMovedText(result.copy, place), () =>
      runWhileLocked(result.copy, async () => {
        if (await saveIfOpen(result.copy)) {
          await undoTransfer(result, createFollow(result.copy, space))
        }
      })
    )
    return result.copy
  }

  function getMovedText(page: Resource, place: Place | null) {
    const name = getPageName(page)
    return place
      ? $gettext('»%{name}« is now in »%{folder}«', { name, folder: getPlaceLabel(place) })
      : $gettext('The page is now called »%{name}«', { name })
  }

  return { canMove, getFolderOf, movePageTo, moveToFolder, showResult }
}
