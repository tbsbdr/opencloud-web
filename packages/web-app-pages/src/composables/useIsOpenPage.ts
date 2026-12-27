import { unref } from 'vue'
import type { Resource } from '@opencloud-eu/web-client'
import { useResourcesStore } from '@opencloud-eu/web-pkg'
import { useOpenPage } from './useOpenPage'

/** Whether a menu or the sidebar is about the open page, which can also be about its folder. */
export function useIsOpenPage() {
  const resourcesStore = useResourcesStore()
  const { openPage } = useOpenPage()

  return function isOpenPage(resources: Resource[] = []) {
    const file = unref(openPage)?.file
    return (
      !!file &&
      resources.length === 1 &&
      [file.id, resourcesStore.currentFolder?.id].includes(resources[0].id)
    )
  }
}
