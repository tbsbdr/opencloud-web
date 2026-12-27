import omit from 'lodash-es/omit'
import { computed, unref, watch } from 'vue'
import { queryItemAsString, useRouteQuery, useRouter, useViewMode } from '@opencloud-eu/web-pkg'
import { pageIdQueryName, pagesViewMode } from '../helpers/pages'
import { usePagesMode } from './usePagesMode'

/**
 * Keeps the view and the route in step: the link to a page opens it for everybody, no matter which
 * view they prefer, and in the other views the route has no page.
 */
export function usePagesRoute() {
  const router = useRouter()
  const viewMode = useViewMode()
  const { isAvailable } = usePagesMode()
  const pageIdQuery = useRouteQuery(pageIdQueryName)
  const pageId = computed(() => queryItemAsString(unref(pageIdQuery)))

  watch(
    [pageId, isAvailable],
    () => {
      if (unref(pageId) && unref(isAvailable)) {
        viewMode.value = pagesViewMode
      }
    },
    { immediate: true }
  )
  watch(viewMode, (mode) => {
    if (mode !== pagesViewMode && unref(pageId)) {
      router.replace({ query: omit(unref(router.currentRoute).query, pageIdQueryName) })
    }
  })
}
