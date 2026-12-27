import { markRaw, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import {
  isPersonalSpaceResource,
  isProjectSpaceResource,
  isTrashResource
} from '@opencloud-eu/web-client'
import {
  defineLazyComponent,
  type FileAction,
  type FileActionOptions,
  useModals,
  useUserStore
} from '@opencloud-eu/web-pkg'
import { getPageTitle } from '../helpers/pages'
import { useAi } from './useAi'
import { useAiSettings } from './useAiSettings'
import { usePagesMode } from './usePagesMode'

const TidyUpModal = defineLazyComponent(() => import('../components/TidyUpModal.vue'))

/** Sorts the files of a folder with AI. Rarely needed, so it is only in the menu. */
export function useTidyUpAction() {
  const { $gettext } = useGettext()
  const { dispatchModal } = useModals()
  const userStore = useUserStore()
  const { isPagesMode } = usePagesMode()
  const { canRead, isConfigured } = useAi()
  const { openSettings } = useAiSettings()

  function isVisible({ space, resources }: FileActionOptions) {
    if (!unref(isPagesMode) || resources?.length !== 1 || !space || space.disabled) {
      return false
    }
    const [resource] = resources
    return (
      // the files of a share are in the order of somebody else
      (isPersonalSpaceResource(space) || isProjectSpaceResource(space)) &&
      resource.isFolder &&
      !isTrashResource(resource) &&
      canRead(resource) &&
      !!resource.canUpload?.({ user: userStore.user })
    )
  }

  const action: FileAction = {
    name: 'tidy-up',
    icon: 'sparkling',
    label: () => $gettext('Tidy up with AI …'),
    isVisible,
    handler: ({ space, resources: [folder] }) => {
      if (!unref(isConfigured)) {
        openSettings()
        return
      }
      dispatchModal({
        title: $gettext('Tidy up »%{name}«', { name: getPageTitle(space, folder) }),
        confirmText: $gettext('Apply'),
        confirmDisabled: true,
        customComponent: markRaw(TidyUpModal),
        customComponentAttrs: () => ({ space, path: folder.path || '/' })
      })
    },
    class: 'oc-files-actions-tidy-up'
  }

  return { action }
}
