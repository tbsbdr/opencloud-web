import { computed, shallowRef, unref, watch } from 'vue'
import type { Resource } from '@opencloud-eu/web-client'
import { queryItemAsString, useRoute, useRouteQuery } from '@opencloud-eu/web-pkg'
import { findIndexFile, pageIdQueryName } from '../helpers/pages'

/**
 * The file the route asks for, or the index file of the folder. It stays while the folder gets
 * loaded again, which empties the resources for a moment.
 */
export function useCurrentPage({
  resources,
  isLoading
}: {
  resources: () => Resource[]
  isLoading: () => boolean
}) {
  const route = useRoute()
  const pageIdQuery = useRouteQuery(pageIdQueryName)
  const pageId = computed(() => queryItemAsString(unref(pageIdQuery)))

  const location = computed(() => `${unref(route).path}:${unref(pageId) ?? ''}`)
  const loadedPage = computed(() =>
    unref(pageId)
      ? resources().find(({ isFolder, fileId }) => !isFolder && fileId === unref(pageId))
      : findIndexFile(resources())
  )

  const page = shallowRef<Resource>()
  let pageLocation = ''
  watch(
    [loadedPage, location, isLoading],
    ([resource, newLocation, loading]) => {
      if (loading && !resource && pageLocation === newLocation) {
        return
      }
      page.value = resource
      pageLocation = newLocation
    },
    { immediate: true }
  )

  return { pageId, page }
}
