import { computed, unref, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import { dirname, isSpaceResource, Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useAbility, useMessages, useUserStore } from '@opencloud-eu/web-pkg'
import { changePageMeta, PageMeta } from '../helpers/folderMeta'
import { useFolderMeta } from './useFolderMeta'

/** What makes a page recognizable, it is stored in the folder the page lies in. */
export function usePageDecoration({
  space,
  resource,
  folder
}: {
  space: () => SpaceResource
  /** the file, or the folder for the page of a folder */
  resource: () => Resource | undefined
  /** the folder that is open */
  folder: () => Resource | null
}) {
  const { $gettext } = useGettext()
  const userStore = useUserStore()
  const ability = useAbility()
  const { showErrorMessage } = useMessages()
  const { getMeta, loadMeta, updateMeta } = useFolderMeta()

  // a root has no parent, it describes itself
  const isRoot = computed(() => {
    const { path = '/' } = resource() ?? {}
    return path === '/' || isSpaceResource(resource())
  })
  const metaPath = computed(() => (unref(isRoot) ? '/' : dirname(resource().path) || '/'))
  watch([() => space().id, metaPath], () => loadMeta(space(), unref(metaPath)), {
    immediate: true
  })
  const meta = computed<PageMeta>(
    () => getMeta(space().id, unref(metaPath)).pages[resource()?.fileId] ?? {}
  )

  const canDecorate = computed(() => {
    if (!resource()) {
      return false
    }
    const { user } = userStore
    // who may rename a folder may also write next to it
    return resource().isFolder && !unref(isRoot)
      ? !!resource().canRename?.({ user, ability })
      : !!folder()?.canUpload?.({ user })
  })

  async function decorate(patch: PageMeta) {
    const { fileId } = resource()
    try {
      await updateMeta(space(), unref(metaPath), (folderMeta) =>
        changePageMeta(folderMeta, fileId, patch)
      )
    } catch (error) {
      console.error(error)
      showErrorMessage({ title: $gettext('Page could not be changed'), errors: [error] })
    }
  }

  return { meta, canDecorate, decorate }
}
