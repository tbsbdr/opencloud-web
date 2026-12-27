import type { RecentEntry } from './recent'

export interface RecentAction extends RecentEntry {
  action: 'opened' | 'edited'
  /** How many items got changed at once, the resource stands for all of them. */
  count?: number
}

export interface RecentChange {
  id: string
  at: string
  /** Null for the root of the space. */
  folderId: string | null
  /** For the page of a folder, which stands for its folder. */
  isPage: boolean
}

/**
 * That many items without a longer pause are an upload, a copy or the like. Working on many files
 * that way is fine too: what got opened is in the list anyway, next to the folder.
 */
const minBulkSize = 10
const maxPause = 10 * 60_000
/** The folder has the others, so that one upload doesn't push out everything else. */
const maxBulkItems = 20

/** Splits the changes, newest first, wherever there was a longer pause. */
function getSessions(changes: RecentChange[]) {
  const sessions: RecentChange[][] = []
  let previousTime = 0
  for (const change of changes) {
    const time = Date.parse(change.at)
    if (!sessions.length || previousTime - time > maxPause) {
      sessions.push([])
    }
    sessions.at(-1).push(change)
    previousTime = time
  }
  return sessions
}

function countItems(changes: RecentChange[], folderId: string | null) {
  return new Set(changes.map(({ id }) => id).filter((id) => id !== folderId)).size
}

/**
 * Groups the changes of a session by the folder that can stand for them: the topmost new one of an
 * uploaded tree. Those with only a few changes go along with the folder they got added to.
 */
function groupByFolder(session: RecentChange[]) {
  const folderIds = new Map(session.map(({ id, folderId }) => [id, folderId]))
  const usedFolderIds = new Set(folderIds.values())
  const tops = new Map<string | null, string | null>()

  function getTop(id: string | null) {
    const path = new Set<string | null>()
    let top = id
    // a folder moved back and forth could lead in circles
    while (!path.has(top) && folderIds.has(folderIds.get(top))) {
      path.add(top)
      top = folderIds.get(top)
    }
    return top
  }

  function add(
    groups: Map<string | null, RecentChange[]>,
    id: string | null,
    changes: RecentChange[]
  ) {
    if (!groups.has(id)) {
      groups.set(id, [])
    }
    groups.get(id).push(...changes)
  }

  const byTop = new Map<string | null, RecentChange[]>()
  for (const change of session) {
    const folderId = usedFolderIds.has(change.id) ? change.id : change.folderId
    if (!tops.has(folderId)) {
      tops.set(folderId, getTop(folderId))
    }
    add(byTop, tops.get(folderId), [change])
  }

  const groups = new Map<string | null, RecentChange[]>()
  for (const [top, changes] of byTop) {
    const isSmall = countItems(changes, top) < minBulkSize
    add(groups, isSmall && folderIds.has(top) ? folderIds.get(top) : top, changes)
  }
  return groups
}

/**
 * What the user edited in a space, with a single action for many changes at once. `bulk` has what
 * those stand for.
 */
export function summarizeChanges(changes: RecentChange[]) {
  const actions: RecentAction[] = []
  const bulk: RecentAction[] = []
  for (const session of getSessions(changes)) {
    for (const [folderId, group] of groupByFolder(session)) {
      const count = countItems(group, folderId)
      const isBulk = count >= minBulkSize
      if (isBulk) {
        // the root of a space can't be listed, so an item stands for the others
        const { id, at } = group[0]
        actions.push({ id: folderId ?? id, at, action: 'edited', count })
      }
      const items = isBulk ? group.slice(0, maxBulkItems) : group
      for (const { id, at, folderId: parentId, isPage } of items) {
        const shownId = isPage ? parentId : id
        if (shownId) {
          ;(isBulk ? bulk : actions).push({ id: shownId, at, action: 'edited' })
        }
      }
    }
  }
  return { actions, bulk }
}
