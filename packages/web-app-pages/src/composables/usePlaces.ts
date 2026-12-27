import PQueue from 'p-queue'
import { useGettext } from 'vue3-gettext'
import {
  isPersonalSpaceResource,
  isProjectSpaceResource,
  isShareSpaceResource,
  type Resource,
  type SpaceResource
} from '@opencloud-eu/web-client'
import {
  useClientService,
  useConfigStore,
  useSpacesStore,
  useUserStore
} from '@opencloud-eu/web-pkg'
import { getPageName, isIndexFile, isTextPageName } from '../helpers/pages'
import type { Place } from '../helpers/places'

// enough for a wiki, more would take too long to wait for
const maxDepth = 4
const maxFolders = 150
const maxPagesPerFolder = 8

export interface FolderListing {
  space: SpaceResource
  folder: Resource
  children: Resource[]
  /** whether others can see what is in it */
  isShared: boolean
}

/** Finds the folders of the user. */
export function usePlaces() {
  const { $gettext } = useGettext()
  const { webdav } = useClientService()
  const configStore = useConfigStore()
  const spacesStore = useSpacesStore()
  const userStore = useUserStore()

  /**
   * The folders from the given ones down, level by level. Without hidden ones, and without vaults:
   * a page would leave them, or get into them, without anybody noticing.
   */
  async function listTree(start: { space: SpaceResource; path: string }[]) {
    const queue = new PQueue({
      concurrency: configStore.options.concurrentRequests.resourceBatchActions
    })
    const listings: FolderListing[] = []
    let isComplete = start.length <= maxFolders
    let level = start
      .slice(0, maxFolders)
      .map((folder) => ({ ...folder, isShared: !isPersonalSpaceResource(folder.space) }))
    for (let depth = 0; level.length; depth++) {
      const lists = await Promise.all(
        level.map(({ space, path }) =>
          // a folder that can't be read is no place for a page
          queue.add(() => webdav.listFiles(space, { path }).catch((): null => null))
        )
      )
      const nextLevel: typeof level = []
      lists.forEach((list, index) => {
        if (!list || list.resource.isInVault) {
          return
        }
        const { space } = level[index]
        const { resource: folder, children } = list
        // who has a folder also has what is below it
        const isShared = level[index].isShared || folder.shareTypes?.length > 0
        listings.push({ space, folder, children, isShared })
        const subfolders = children.filter(
          ({ isFolder, name, isInVault }) => isFolder && !name.startsWith('.') && !isInVault
        )
        nextLevel.push(...subfolders.map(({ path }) => ({ space, path, isShared })))
      })
      const freeCount = depth < maxDepth ? Math.max(0, maxFolders - listings.length) : 0
      isComplete &&= nextLevel.length <= freeCount
      level = nextLevel.slice(0, freeCount)
    }
    return { listings, isComplete }
  }

  function canWriteIn(folder: Resource) {
    return folder.canUpload?.({ user: userStore.user }) === true
  }

  function getSpaceName(space: SpaceResource) {
    return isPersonalSpaceResource(space) ? $gettext('Personal') : space.name
  }

  function getOtherSpaces(space: SpaceResource) {
    // the comments and the trash of a share belong to its owner
    if (isShareSpaceResource(space)) {
      return []
    }
    const { personalSpace, spaces } = spacesStore
    const others = [
      ...(personalSpace ? [personalSpace] : []),
      ...spaces.filter((other) => isProjectSpaceResource(other) && !other.disabled)
    ]
    return others.filter(({ id }) => id !== space.id)
  }

  /** The folders the user can write in, those of the given space first and then of all others. */
  async function listPlaces(space: SpaceResource) {
    const others = getOtherSpaces(space)
    // each with a limit of its own, many spaces must not hide the folders of this one
    const trees = await Promise.all(
      [[space], others].map((spaces) =>
        listTree(spaces.map((target) => ({ space: target, path: '/' })))
      )
    )
    const places = trees
      .flatMap(({ listings }) => listings)
      .filter(({ folder }) => canWriteIn(folder))
      .map(({ space, folder, children, isShared }): Place => {
        const pages = children.filter((child) => isTextPageName(child.name) && !isIndexFile(child))
        return {
          space,
          spaceName: getSpaceName(space),
          folder,
          pages: pages.slice(0, maxPagesPerFolder).map(getPageName),
          isShared
        }
      })
    // by space, level by level nobody finds anything
    const ranks = new Map([space, ...others].map(({ id }, index) => [id, index]))
    places.sort(
      (a, b) =>
        ranks.get(a.space.id) - ranks.get(b.space.id) || a.folder.path.localeCompare(b.folder.path)
    )
    return { places, isComplete: trees.every(({ isComplete }) => isComplete) }
  }

  return { listTree, listPlaces, canWriteIn, getSpaceName }
}
