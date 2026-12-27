import { computed, unref } from 'vue'
import { Resource } from '@opencloud-eu/web-client'
import { useExtensionRegistry } from '@opencloud-eu/web-pkg'
import { navTreeExtensionPoint } from '../../extensionPoints'

/** The files an extension wants to have in the sidebar folder trees, none without one. */
export function useNavTreeFiles() {
  const extensionRegistry = useExtensionRegistry()

  const navTree = computed(() => {
    return extensionRegistry
      .requestExtensions(navTreeExtensionPoint)
      .map(({ navTree }) => navTree)
      .find(({ isActive }) => isActive())
  })

  /** whether the trees list a resource of a folder */
  function isListed(resource: Resource) {
    return resource.isFolder || !!unref(navTree)?.isFileListed(resource)
  }

  return { navTree, isListed }
}
