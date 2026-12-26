import { unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import { isIncomingShareResource, isTrashResource } from '@opencloud-eu/web-client'
import { FileAction, FileActionOptions, useRouter } from '@opencloud-eu/web-pkg'
import { createPageLocation, isIndexFile, isPageFile } from '../helpers/pages'
import { usePagesMode } from './usePagesMode'

/** Opens documents as page instead of in their app, only for users of the pages view. */
export function useOpenPageAction() {
  const { $gettext } = useGettext()
  const router = useRouter()
  const { isPagesMode, canShowPages } = usePagesMode()

  function isVisible({ space, resources }: FileActionOptions) {
    if (!unref(isPagesMode) || resources?.length !== 1 || !canShowPages(space)) {
      return false
    }
    const [resource] = resources
    if (isTrashResource(resource) || (!isPageFile(resource) && !isIndexFile(resource))) {
      return false
    }
    // a single shared file has no folder it could be opened in
    return !!resource.path && resource.path !== '/' && !isIncomingShareResource(resource)
  }

  const action: FileAction = {
    name: 'open-page',
    icon: 'book-open',
    label: () => $gettext('Open in Pages'),
    isVisible,
    route: ({ space, resources }) => createPageLocation(space, resources[0]),
    handler: ({ space, resources }) => {
      router.push(createPageLocation(space, resources[0]))
    },
    class: 'oc-files-actions-open-page'
  }

  return { action }
}
