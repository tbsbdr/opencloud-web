import { computed, unref } from 'vue'
import { isPublicSpaceResource, SpaceResource } from '@opencloud-eu/web-client'
import { useAuthStore, useEmbedMode, useViewMode } from '@opencloud-eu/web-pkg'
import { pagesViewMode } from '../helpers/pages'

/** Whether pages can be shown at all, and whether the user wants to see them. */
export function usePagesMode() {
  const authStore = useAuthStore()
  const { isEnabled: isEmbedModeEnabled } = useEmbedMode()
  const viewMode = useViewMode()

  const isAvailable = computed(() => authStore.userContextReady && !unref(isEmbedModeEnabled))
  const isPagesMode = computed(() => unref(isAvailable) && unref(viewMode) === pagesViewMode)

  /** Pages are for the spaces and shares of signed in users, not for public links. */
  function canShowPages(space: SpaceResource | undefined) {
    return unref(isAvailable) && !!space && !isPublicSpaceResource(space)
  }

  return { isAvailable, isPagesMode, canShowPages }
}
