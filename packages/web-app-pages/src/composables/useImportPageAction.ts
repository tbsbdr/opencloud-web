import { markRaw, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import {
  defineLazyComponent,
  FileAction,
  useModals,
  useResourcesStore,
  useUserStore
} from '@opencloud-eu/web-pkg'
import { usePagesMode } from './usePagesMode'

// brings the editor along
const ImportPageModal = defineLazyComponent(() => import('../components/ImportPageModal.vue'))

/** Turns a document of the device into a page of the current folder. */
export function useImportPageAction() {
  const { $gettext } = useGettext()
  const { dispatchModal } = useModals()
  const { isPagesMode, canShowPages } = usePagesMode()
  const resourcesStore = useResourcesStore()
  const userStore = useUserStore()

  const action: FileAction = {
    name: 'import-page',
    icon: 'file-word',
    label: () => $gettext('Import Word or Markdown'),
    isVisible: ({ space }) =>
      unref(isPagesMode) &&
      canShowPages(space) &&
      resourcesStore.currentFolder?.canUpload?.({ user: userStore.user }) === true,
    handler: ({ space }) => {
      const { path: folderPath } = resourcesStore.currentFolder
      dispatchModal({
        title: $gettext('Import Word or Markdown'),
        confirmText: $gettext('Import'),
        confirmDisabled: true,
        customComponent: markRaw(ImportPageModal),
        customComponentAttrs: () => ({ space, folderPath })
      })
    },
    class: 'oc-files-actions-import-page'
  }

  return { action }
}
