import { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { SortDir } from '@opencloud-eu/design-system/helpers'
import {
  ExtensionRegistry,
  getParentPaths,
  getVaultClaim,
  nameSort,
  sortHelper
} from '@opencloud-eu/web-pkg'
import { normalizePath } from './path'

/** sorts by name like the file list does, e.g. "Folder 2" before "Folder 10", folders first */
export function sortNavTreeResources<T extends Resource>(resources: T[]): T[] {
  return sortHelper(resources, [nameSort], nameSort.name, SortDir.Asc, true)
}

/**
 * Whether a folder is in a vault, or one itself. The trees leave vaults out: their names can be
 * encrypted, and cleartext names of an unlocked vault must not stay around once it gets locked.
 */
export function isNavTreeVaultPath(
  extensionRegistry: ExtensionRegistry,
  space: SpaceResource,
  path: string
) {
  return !!getVaultClaim(extensionRegistry, space, path)
}

/** identifies a folder in the sidebar nav tree */
export function getNavTreeNodeKey(spaceId: string, path: string) {
  return `${spaceId}:${normalizePath(path)}`
}

export function parseNavTreeNodeKey(key: string) {
  const separator = key.indexOf(':/')
  return { spaceId: key.slice(0, separator), path: key.slice(separator + 1) }
}

/** the paths of all folders above the given one, starting at the space root */
export function getNavTreeAncestorPaths(path: string) {
  if (normalizePath(path) === '/') {
    return []
  }
  // they leave out the root and start at the closest folder
  return ['/', ...getParentPaths(path).reverse()]
}
