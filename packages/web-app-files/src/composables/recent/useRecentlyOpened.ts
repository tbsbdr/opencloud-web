import debounce from 'lodash-es/debounce'
import { isPublicSpaceResource } from '@opencloud-eu/web-client'
import {
  eventBus,
  isIndexFile,
  ResourceOpenedEvent,
  resourceOpenedEventTopic,
  useResourcesStore
} from '@opencloud-eu/web-pkg'
import { createRecentEntry, mergeRecentEntries, RecentEntry } from '../../helpers/recent'
import { useRecentFile } from './useRecentFile'

/** Folders on the way to somewhere else don't count. */
const folderDelay = 3_000

/** Each write makes the server keep a version, so several openings share one. */
const writeDelay = 10_000
const maxWriteDelay = 60_000

/** Views load again while they are open, that is no new opening. */
const sameOpeningDuration = 10 * 60_000

// what isn't in the file yet, the view shows it already
let unsaved: RecentEntry[] = []
let last: RecentEntry | null = null

export function getUnsavedOpened() {
  return unsaved
}

/** Remembers the folders and files the user opens. */
export function useRecentlyOpened() {
  const { addOpened } = useRecentFile()
  const resourcesStore = useResourcesStore()
  let folderTimer: ReturnType<typeof setTimeout>

  async function save() {
    const entries = unsaved
    if (!entries.length) {
      return
    }
    try {
      await addOpened(entries)
      unsaved = unsaved.filter((entry) => !entries.includes(entry))
    } catch (error) {
      // the entries go along with the next opening
      console.error(error)
    }
  }
  const saveSoon = debounce(save, writeDelay, { maxWait: maxWriteDelay })

  function remember(entry: RecentEntry) {
    const isSameOpening =
      last?.id === entry.id && Date.parse(entry.at) - Date.parse(last.at) < sameOpeningDuration
    if (isSameOpening) {
      return
    }
    last = entry
    unsaved = mergeRecentEntries([entry, ...unsaved])
    saveSoon()
  }

  function onOpened({ space, resource }: ResourceOpenedEvent) {
    clearTimeout(folderTimer)
    if (isPublicSpaceResource(space)) {
      return
    }
    const entry = createRecentEntry(space, resource)
    if (!entry) {
      return
    }
    if (resource.isFolder) {
      // others are only the way to a file, the view has loaded what is in it
      if (!resourcesStore.resources.some(isIndexFile)) {
        return
      }
      folderTimer = setTimeout(() => remember(entry), folderDelay)
      return
    }
    remember(entry)
  }

  function onVisibilityChange() {
    if (document.visibilityState === 'hidden') {
      saveSoon.flush()
    }
  }

  function subscribe() {
    const token = eventBus.subscribe(resourceOpenedEventTopic, onOpened)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      eventBus.unsubscribe(resourceOpenedEventTopic, token)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      clearTimeout(folderTimer)
      saveSoon.cancel()
      unsaved = []
      last = null
    }
  }

  return { subscribe }
}
