import { computed, unref, watch } from 'vue'
import debounce from 'lodash-es/debounce'
import partition from 'lodash-es/partition'
import { dirname, Resource, SpaceResource, urlJoin } from '@opencloud-eu/web-client'
import {
  eventBus,
  getSucceededTransfers,
  locationSpacesGeneric,
  OcUppyFile,
  ResourcesChangedEvent,
  resourcesChangedEventTopic,
  TransferFinishedEvent,
  transferFinishedEventTopic,
  TransferType,
  UppyService,
  useExtensionRegistry,
  useResourcesStore,
  useRouteName,
  useService,
  useSpacesStore
} from '@opencloud-eu/web-pkg'
import {
  getNavTreeAncestorPaths,
  getNavTreeNodeKey,
  isNavTreeVaultPath,
  parseNavTreeNodeKey
} from '../../helpers/sidebarNavTree'
import { useSidebarNavTreeStore } from '../piniaStores'
import { normalizePath } from '../../helpers/path'
import { useNavTreeFiles } from './useNavTreeFiles'
import { useNavTreeLoader } from './useNavTreeLoader'

interface FolderRef {
  space: SpaceResource
  path: string
}

/**
 * Keeps the sidebar folder trees up to date: after a change, the folders the trees know whose
 * subfolders changed get loaded again. Only folders matter for the trees, and the files an
 * extension lists in them:
 * - own changes, e.g. renaming the open folder via the breadcrumb or deleting a folder out of
 *   search results
 * - moved or copied resources, wherever that happened (tree drop, files view drop, location
 *   picker, clipboard): every transfer reports when it finished
 * - uploaded folders
 * - the folders of the folder open in the main view, e.g. one created there
 */
export function useNavTreeSync() {
  const spacesStore = useSpacesStore()
  const resourcesStore = useResourcesStore()
  const routeName = useRouteName()
  const extensionRegistry = useExtensionRegistry()
  const uppyService = useService<UppyService>('$uppyService')
  const navTreeStore = useSidebarNavTreeStore()
  const { refreshFolder } = useNavTreeLoader()
  const { navTree, isListed } = useNavTreeFiles()

  function refreshFolders(folders: FolderRef[]) {
    folders.forEach(({ space, path }) => refreshFolder(space, path))
  }

  function syncChange(event: ResourcesChangedEvent) {
    const { space } = event
    switch (event.kind) {
      case 'renamed':
        // the new name can make a file one that is listed, or the other way round
        if (event.resource.isFolder || unref(navTree)) {
          refreshFolder(space, dirname(event.oldPath))
        }
        break
      case 'deleted':
        refreshFolders(
          event.resources.filter(isListed).map(({ path }) => ({ space, path: dirname(path) }))
        )
        break
      case 'restored': {
        // a restored folder might have replaced one at its path
        const restoredFolders = event.resources.filter(({ isFolder }) => isFolder)
        const paths = [
          ...restoredFolders.map(({ path }) => path),
          ...event.resources.map(({ path }) => dirname(path)),
          // the folders above a created one might have been missing and created as well
          ...event.createdFolderPaths.flatMap(getNavTreeAncestorPaths)
        ]
        refreshFolders(paths.map((path) => ({ space, path })))
        break
      }
    }
  }

  // whether the loaded subfolders of the parent of a folder list it
  function isFolderListed(space: SpaceResource, path: string) {
    const folders = navTreeStore.getLoadedFolders(getNavTreeNodeKey(space.id, dirname(path)))
    return !!folders?.some((folder) => normalizePath(folder.path) === normalizePath(path))
  }

  // the targets, the parents of targets created on the way (e.g. in the location picker), the old
  // parents of moved folders and folders that got replaced
  function syncTransfer({ transferData, successful }: TransferFinishedEvent) {
    const folders = transferData.flatMap(({ targetSpace, targetFolder }) => {
      const target = { space: targetSpace, path: targetFolder.path }
      if (isFolderListed(targetSpace, targetFolder.path)) {
        return [target]
      }
      return [target, { space: targetSpace, path: dirname(targetFolder.path) }]
    })
    for (const transfer of getSucceededTransfers(transferData, successful)) {
      const { resource, sourceSpace, targetSpace, path, overwrite, transferType } = transfer
      if (!isListed(resource)) {
        continue
      }
      if (overwrite && resource.isFolder) {
        folders.push({ space: targetSpace, path })
      }
      if (transferType === TransferType.MOVE) {
        folders.push({ space: sourceSpace, path: dirname(resource.path) })
      }
    }
    refreshFolders(folders)
  }

  // files can change by the hundreds, e.g. while uploading. their folders get loaded once it calms
  // down, and now and then until then.
  const foldersOfFiles = new Map<string, FolderRef>()
  const refreshFoldersOfFiles = debounce(
    () => {
      refreshFolders([...foldersOfFiles.values()])
      foldersOfFiles.clear()
    },
    500,
    { maxWait: 5000 }
  )
  function refreshFolderOfFile(space: SpaceResource, path: string) {
    foldersOfFiles.set(getNavTreeNodeKey(space.id, path), { space, path })
    refreshFoldersOfFiles()
  }

  // an upload created a folder or file, its parent lists it from now on
  function syncUpload({ meta }: OcUppyFile) {
    const space = meta && spacesStore.getSpace(meta.spaceId)
    if (!space || (!meta.isFolder && !unref(navTree))) {
      return
    }
    // the path of the parent below the upload target
    const path = urlJoin(meta.currentFolder, meta.relativeFolder)
    if (meta.isFolder) {
      refreshFolder(space, path)
      return
    }
    refreshFolderOfFile(space, path)
  }

  // the folders got loaded without files as long as no extension listed any
  function loadFiles() {
    for (const key of Object.keys(navTreeStore.nodes)) {
      const { spaceId, path } = parseNavTreeNodeKey(key)
      const space = spacesStore.getSpace(spaceId)
      if (space) {
        refreshFolder(space, path)
      }
    }
  }

  // the folder open in the main view and its folders, once they finished loading. folders of a
  // received share carry the storage id and path of the owner's space, they stay out like vaults.
  const openFolder = computed(() => {
    const { currentFolder, resources, resourcesLoading } = resourcesStore
    if (unref(routeName) !== locationSpacesGeneric.name || resourcesLoading) {
      return null
    }
    if (!currentFolder?.storageId || currentFolder.remoteItemId) {
      return null
    }
    const space = spacesStore.getSpace(currentFolder.storageId)
    if (!space || isNavTreeVaultPath(extensionRegistry, space, currentFolder.path)) {
      return null
    }
    const toKey = (items: Resource[]) =>
      items
        .map(({ id, path }) => `${id}:${path}`)
        .sort()
        .join('\n')
    const [folders, files] = partition(resources.filter(isListed), ({ isFolder }) => isFolder)
    return { space, path: currentFolder.path, folders: toKey(folders), files: toKey(files) }
  })

  // the folders of the folder open in the main view changed, e.g. one got created via "New
  // folder", which reports no change. opening a folder changes nothing.
  function watchOpenFolder() {
    let last: (typeof openFolder)['value'] = null
    return watch(
      openFolder,
      (current) => {
        if (!current) {
          return
        }
        const previous = last
        last = current
        const isSameFolder =
          previous?.space.id === current.space.id && previous.path === current.path
        if (!isSameFolder) {
          return
        }
        if (previous.folders !== current.folders) {
          refreshFolder(current.space, current.path)
        } else if (previous.files !== current.files) {
          refreshFolderOfFile(current.space, current.path)
        }
      },
      { immediate: true }
    )
  }

  /**
   * follows the changes, transfers and uploads, for the lifetime of the app. returns how to stop
   * that
   */
  function subscribe() {
    const changesToken = eventBus.subscribe(resourcesChangedEventTopic, syncChange)
    const transfersToken = eventBus.subscribe(transferFinishedEventTopic, syncTransfer)
    const uploadsToken = uppyService.subscribe('uploadSuccess', syncUpload)
    const stopWatchingOpenFolder = watchOpenFolder()
    const stopWatchingNavTree = watch(navTree, (current) => current && loadFiles())
    return () => {
      eventBus.unsubscribe(resourcesChangedEventTopic, changesToken)
      eventBus.unsubscribe(transferFinishedEventTopic, transfersToken)
      uppyService.unsubscribe('uploadSuccess', uploadsToken)
      refreshFoldersOfFiles.cancel()
      stopWatchingNavTree()
      stopWatchingOpenFolder()
    }
  }

  return { subscribe }
}
