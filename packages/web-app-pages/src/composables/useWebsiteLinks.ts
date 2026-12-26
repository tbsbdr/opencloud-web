import { computed, ref, shallowRef, unref, watch } from 'vue'
import { isLinkShare, LinkShare, Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useClientService, useSharesStore } from '@opencloud-eu/web-pkg'

// tells the link of a website from the other links of a page, never translated
export const websiteLinkName = 'Pages website'

/**
 * The links that show the given files and folders as website. The sidebar only has the links of what
 * is selected, which isn't always the open page.
 */
export function useWebsiteLinks({
  space,
  resources
}: {
  space: () => SpaceResource
  resources: () => Resource[]
}) {
  const { graphAuthenticated } = useClientService()
  const sharesStore = useSharesStore()

  const links = shallowRef<LinkShare[]>([])
  const state = ref<'loading' | 'ready' | 'failed'>('loading')

  let latestLoad = 0
  async function loadLinks() {
    const id = ++latestLoad
    try {
      const results = await Promise.all(
        resources().map(({ fileId }) =>
          graphAuthenticated.permissions.listPermissions(space().id, fileId, sharesStore.graphRoles)
        )
      )
      if (id === latestLoad) {
        links.value = results
          .flatMap(({ shares }) => shares.filter(isLinkShare))
          .filter(({ displayName }) => displayName === websiteLinkName)
        state.value = 'ready'
      }
    } catch (error) {
      console.error(error)
      if (id === latestLoad) {
        // nobody should publish a second time because of that
        state.value = 'failed'
      }
    }
  }
  function reload() {
    state.value = 'loading'
    return loadLinks()
  }

  const resourceIds = computed(() => resources().map(({ id }) => id))
  watch(() => unref(resourceIds).join(), reload, { immediate: true })
  // the panel with all links can change them as well
  watch(
    () =>
      sharesStore.linkShares
        .filter(({ resourceId }) => unref(resourceIds).includes(resourceId))
        .map(({ id, displayName, type }) => [id, displayName, type].join())
        .join(),
    loadLinks
  )

  return { links, state, loadLinks, reload }
}
