import { computed, unref } from 'vue'
import { NavTree, queryItemAsString, useRouteQuery } from '@opencloud-eu/web-pkg'
import { folderMetaFileName, sortPages } from '../helpers/folderMeta'
import { createPageLocation, isPageFile, pageIdQueryName } from '../helpers/pages'
import { useFolderMeta } from './useFolderMeta'
import { usePageProperties } from './usePageProperties'
import { usePageRows } from './usePageRows'
import { usePagesMode } from './usePagesMode'

/** Lists the pages in the folder trees of the sidebar, as long as the user is in the pages view. */
export function usePagesNavTree(): NavTree {
  const { isPagesMode } = usePagesMode()
  const { getMeta, loadMeta } = useFolderMeta()
  const { getProperties, loadProperties } = usePageProperties()
  const pageIdQuery = useRouteQuery(pageIdQueryName)
  const pageId = computed(() => queryItemAsString(unref(pageIdQuery)))

  return {
    isActive: () => unref(isPagesMode),
    isFileListed: isPageFile,
    getFileLocation: ({ space, resource }) => createPageLocation(space, resource),
    isCurrent: ({ resource }) => (unref(pageId) ? resource.fileId === unref(pageId) : undefined),
    // only some folders have a meta file, the others need no further request
    onFolderLoaded: ({ space, path, children, signal }) => {
      // nobody has to wait for the icons
      children.forEach((child) => loadProperties(space, child))
      return loadMeta(space, path, {
        exists: children.some(({ name }) => name === folderMetaFileName),
        signal
      })
    },
    sort: ({ spaceId, path }, children) => sortPages(children, getMeta(spaceId, path).order),
    getIcon: ({ space, resource, parent }) => parent && getProperties(space, resource).icon,
    setupRows: usePageRows
  }
}
