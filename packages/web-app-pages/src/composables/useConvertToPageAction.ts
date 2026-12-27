import { markRaw, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import { dirname, isTrashResource } from '@opencloud-eu/web-client'
import {
  defineLazyComponent,
  FileAction,
  FileActionOptions,
  useModals,
  useResourcesStore,
  useUserStore
} from '@opencloud-eu/web-pkg'
import { getExtension } from '../helpers/pages'
import { normalizePath } from '../helpers/path'
import { usePagesMode } from './usePagesMode'

// brings the editor along
const ConvertToPageModal = defineLazyComponent(() => import('../components/ConvertToPageModal.vue'))

const officeExtensions = ['docx', 'xlsx', 'pptx']

/** Office files are for reading here, a page with their content can be edited. */
export function useConvertToPageAction() {
  const { $gettext } = useGettext()
  const { dispatchModal } = useModals()
  const { isPagesMode, canShowPages } = usePagesMode()
  const resourcesStore = useResourcesStore()
  const userStore = useUserStore()

  function isVisible({ space, resources }: FileActionOptions) {
    if (!unref(isPagesMode) || resources?.length !== 1 || !canShowPages(space)) {
      return false
    }
    const [resource] = resources
    const { currentFolder } = resourcesStore
    return (
      !resource.isFolder &&
      !isTrashResource(resource) &&
      officeExtensions.includes(getExtension(resource.name)) &&
      !!resource.canDownload?.() &&
      // the page gets created next to the file
      !!currentFolder?.canUpload?.({ user: userStore.user }) &&
      normalizePath(dirname(resource.path)) === normalizePath(currentFolder.path)
    )
  }

  const action: FileAction = {
    name: 'convert-to-page',
    icon: 'file-edit',
    label: () => $gettext('Edit as page'),
    isVisible,
    handler: ({ space, resources: [resource] }) => {
      dispatchModal({
        title: $gettext('Edit »%{name}« as page', { name: resource.name }),
        confirmText: $gettext('Create page'),
        customComponent: markRaw(ConvertToPageModal),
        customComponentAttrs: () => ({ space, resource })
      })
    },
    class: 'oc-files-actions-convert-to-page'
  }

  return { action }
}
