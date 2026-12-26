import { computed, MaybeRefOrGetter, toValue, unref, watch } from 'vue'
import { SpaceResource } from '@opencloud-eu/web-client'
import { useSidebarNavTreeStore } from '../piniaStores'
import { useNavTreeFiles } from './useNavTreeFiles'
import { getNavTreeAncestorPaths, getNavTreeNodeKey } from '../../helpers/sidebarNavTree'

/**
 * Reveals the current location in a sidebar nav tree while the tree is shown: expands the folders
 * above it, the tree loads them level by level. The current folder itself gets highlighted by its
 * node.
 */
export function useNavTreeReveal({ spaces }: { spaces: MaybeRefOrGetter<SpaceResource[]> }) {
  const navTreeStore = useSidebarNavTreeStore()
  const { navTree } = useNavTreeFiles()

  // the current location once its space is in the tree, the spaces might not be loaded yet when
  // the tree gets shown. a key, so other changes of the spaces (e.g. another space got added)
  // don't reveal it again after the user collapsed folders above it.
  const locationKey = computed(() => {
    const location = navTreeStore.currentLocation
    if (!location || !toValue(spaces).some(({ id }) => id === location.spaceId)) {
      return null
    }
    return getNavTreeNodeKey(location.spaceId, location.path)
  })
  const areFilesListed = computed(() => !!unref(navTree))

  function reveal() {
    const { spaceId, path: locationPath } = navTreeStore.currentLocation
    for (const path of getNavTreeAncestorPaths(locationPath)) {
      navTreeStore.setExpanded(getNavTreeNodeKey(spaceId, path), true)
    }
    // the files in the current folder are in the tree as well
    if (unref(areFilesListed)) {
      navTreeStore.setExpanded(getNavTreeNodeKey(spaceId, locationPath), true)
    }
  }

  watch(
    [locationKey, areFilesListed],
    ([key]) => {
      if (key) {
        reveal()
      }
    },
    { immediate: true }
  )
}
