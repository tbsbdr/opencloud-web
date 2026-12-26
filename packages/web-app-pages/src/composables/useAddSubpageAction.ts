import { unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import { dirname, isTrashResource } from '@opencloud-eu/web-client'
import { FileAction, FileActionOptions, useResourcesStore } from '@opencloud-eu/web-pkg'
import { normalizePath } from '../helpers/path'
import { usePagesMode } from './usePagesMode'
import { useSubpages } from './useSubpages'

/** The way to a subpage without a mouse, the tree has a button for it. */
export function useAddSubpageAction() {
  const { $gettext } = useGettext()
  const resourcesStore = useResourcesStore()
  const { isPagesMode, canShowPages } = usePagesMode()
  const { canHaveSubpages, addSubpage } = useSubpages()

  function isVisible({ space, resources }: FileActionOptions) {
    if (!unref(isPagesMode) || resources?.length !== 1 || !canShowPages(space)) {
      return false
    }
    const [resource] = resources
    if (!resource.path || isTrashResource(resource)) {
      return false
    }
    const { currentFolder } = resourcesStore
    const isInCurrentFolder =
      !!currentFolder && normalizePath(dirname(resource.path)) === normalizePath(currentFolder.path)
    return canHaveSubpages({ resource, parent: isInCurrentFolder ? currentFolder : undefined })
  }

  const action: FileAction = {
    name: 'add-subpage',
    icon: 'file-add',
    label: () => $gettext('Add subpage'),
    isVisible,
    handler: ({ space, resources }) => {
      addSubpage(space, resources[0])
    },
    class: 'oc-files-actions-add-subpage'
  }

  return { action }
}
