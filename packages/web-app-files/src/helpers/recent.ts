import { DateTime } from 'luxon'
import uniqBy from 'lodash-es/uniqBy'
import { dirname, isShareSpaceResource, Resource, SpaceResource } from '@opencloud-eu/web-client'
import { createDefaultFileIconMapping, isHiddenResource, isIndexFile } from '@opencloud-eu/web-pkg'

export interface RecentEntry {
  id: string
  /** ISO date */
  at: string
}

export interface RecentFile {
  opened: RecentEntry[]
}

/** Lies in the personal space, so the list is the same on every device. */
export const recentFilePath = '/.recent.json'

/** The server keeps a version for each write, so the file has to stay small. */
export const maxOpenedEntries = 100

function isRecentEntry(entry: unknown): entry is RecentEntry {
  const { id, at } = (entry ?? {}) as Partial<RecentEntry>
  return typeof id === 'string' && typeof at === 'string' && !Number.isNaN(Date.parse(at))
}

/** Nothing in it is worth an error, a broken file starts anew. */
export function parseRecentFile(content: string): RecentFile {
  try {
    const { opened } = JSON.parse(content)
    return { opened: Array.isArray(opened) ? opened.filter(isRecentEntry) : [] }
  } catch {
    return { opened: [] }
  }
}

/** Each resource once with its latest entry, newest first. */
export function mergeRecentEntries<T extends RecentEntry>(entries: T[]): T[] {
  return uniqBy(
    entries.toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    'id'
  )
}

/**
 * What to remember for an opened resource, null for what is a click away anyway or hidden. The page
 * of a folder stands for its folder.
 */
export function createRecentEntry(space: SpaceResource, resource: Resource): RecentEntry | null {
  const at = new Date().toISOString()
  // a received share has no parent the user knows
  const isInRoot = !isShareSpaceResource(space) && dirname(resource.path) === '/'
  if (isIndexFile(resource)) {
    return isInRoot || !resource.parentFolderId ? null : { id: resource.parentFolderId, at }
  }
  const isRoot = !isShareSpaceResource(space) && resource.path === '/'
  if (isRoot || !resource.fileId || resource.isInVault || isHiddenResource(resource)) {
    return null
  }
  return { id: resource.fileId, at }
}

export type RecentPeriod = 'today' | 'yesterday' | 'week' | 'older'

export function getRecentPeriod(at: string): RecentPeriod {
  const days = DateTime.now().startOf('day').diff(DateTime.fromISO(at).startOf('day'), 'days').days
  if (days < 1) {
    return 'today'
  }
  if (days < 2) {
    return 'yesterday'
  }
  return days < 7 ? 'week' : 'older'
}

export type RecentType =
  'page' | 'document' | 'spreadsheet' | 'presentation' | 'pdf' | 'image' | 'folder'

const typesByIcon: Record<string, RecentType> = {
  'resource-type-note': 'page',
  'resource-type-markdown': 'page',
  'resource-type-document': 'document',
  'resource-type-text': 'document',
  'resource-type-spreadsheet': 'spreadsheet',
  'resource-type-csv': 'spreadsheet',
  'resource-type-presentation': 'presentation',
  'resource-type-pdf': 'pdf',
  'resource-type-image': 'image',
  'resource-type-svg': 'image'
}
const icons = createDefaultFileIconMapping()

/** Undefined for what has no filter of its own, e.g. archives. */
export function getRecentType(
  { isFolder, extension }: Pick<Resource, 'isFolder' | 'extension'>,
  hasPage: boolean
): RecentType | undefined {
  if (isFolder) {
    return hasPage ? 'page' : 'folder'
  }
  return typesByIcon[icons[extension?.toLowerCase()] as string]
}
