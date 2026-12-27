import { computed, unref } from 'vue'
import { NavTree, queryItemAsString, useRouteQuery } from '@opencloud-eu/web-pkg'
import { createPageLocation, isPageFile, pageIdQueryName } from '../helpers/pages'
import { usePagesMode } from './usePagesMode'

/** Lists the pages in the folder trees of the sidebar, as long as the user is in the pages view. */
export function usePagesNavTree(): NavTree {
  const { isPagesMode } = usePagesMode()
  const pageIdQuery = useRouteQuery(pageIdQueryName)
  const pageId = computed(() => queryItemAsString(unref(pageIdQuery)))

  return {
    isActive: () => unref(isPagesMode),
    isFileListed: isPageFile,
    getFileLocation: ({ space, resource }) => createPageLocation(space, resource),
    isCurrent: ({ resource }) => (unref(pageId) ? resource.fileId === unref(pageId) : undefined)
  }
}
