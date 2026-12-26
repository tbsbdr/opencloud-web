import { onBeforeUnmount } from 'vue'
import type { SpaceResource } from '@opencloud-eu/web-client'
import type { NavTreeContext } from '@opencloud-eu/web-pkg'

type RefreshFolder = NavTreeContext['refreshFolder']

// one per folder tree that is shown
const refreshers = new Set<RefreshFolder>()

/** Lets the folder trees show pages that got created anywhere in the app. */
export function useTreeRefresh() {
  /** Has to be called in the setup of a tree. */
  function registerTree({ refreshFolder }: Pick<NavTreeContext, 'refreshFolder'>) {
    refreshers.add(refreshFolder)
    onBeforeUnmount(() => refreshers.delete(refreshFolder))
  }

  function refreshTrees(space: SpaceResource, path: string) {
    refreshers.forEach((refreshFolder) => refreshFolder(space, path))
  }

  return { registerTree, refreshTrees }
}
