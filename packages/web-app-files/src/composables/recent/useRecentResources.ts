import { useTask } from 'vue-concurrency'
import {
  call,
  isPersonalSpaceResource,
  isProjectSpaceResource,
  Resource,
  SearchResource,
  SpaceResource
} from '@opencloud-eu/web-client'
import type { Activity } from '@opencloud-eu/web-client/graph/generated'
import {
  indexFileNames,
  isHiddenResource,
  isIndexFile,
  useClientService,
  useSearch,
  useSpacesStore,
  useUserStore
} from '@opencloud-eu/web-pkg'
import { mergeRecentEntries, RecentEntry } from '../../helpers/recent'
import { RecentAction, RecentChange, summarizeChanges } from '../../helpers/recentChanges'
import { getUnsavedOpened } from './useRecentlyOpened'
import { useRecentFile } from './useRecentFile'

const maxResources = 100
/** One request per space, so only for those with something recent in them. */
const maxSpaces = 10
const maxSpaceAge = 30 * 24 * 60 * 60_000
const activitiesPerSpace = 200
/** In a second step, as those of others and a big upload can push out what the user did. */
const maxActivitiesPerSpace = 2000

interface ActivityVariables {
  user?: { id: string }
  sharee?: unknown
  resource?: { id: string; name: string }
  folder?: { id: string }
}

type SpaceChanges = ReturnType<typeof summarizeChanges> & {
  /** The time of the oldest one if there are more, else null. */
  cutOffAt: string | null
}

/**
 * What the user opened, edited or uploaded lately, newest first. A workaround until the backend can
 * tell, see docs/recent.md.
 */
export function useRecentResources() {
  const { graphAuthenticated } = useClientService()
  const spacesStore = useSpacesStore()
  const userStore = useUserStore()
  const { readOpened } = useRecentFile()
  const { search } = useSearch()

  const changesPerSpace = new Map<string, SpaceChanges>()
  let opened: RecentAction[] = []
  /** The spaces in which older changes would make it into the list. */
  let incompleteSpaceIds: string[] = []

  function getActiveSpaces() {
    const isRecent = ({ mdate }: SpaceResource) => Date.now() - Date.parse(mdate) < maxSpaceAge
    return spacesStore.spaces
      .filter(
        (space) =>
          (isProjectSpaceResource(space) ||
            (isPersonalSpaceResource(space) && space.isOwner(userStore.user))) &&
          !space.disabled &&
          isRecent(space)
      )
      .toSorted((a, b) => Date.parse(b.mdate) - Date.parse(a.mdate))
      .slice(0, maxSpaces)
  }

  /** Null for activities of others and for what isn't about a visible file or folder. */
  function getChange({ template, times }: Activity): RecentChange | null {
    // FIXME: graph sdk type is wrong
    const { user, sharee, resource, folder } = (template?.variables ?? {}) as ActivityVariables
    if (user?.id !== userStore.user.id || sharee || !resource || isHiddenResource(resource)) {
      return null
    }
    // the id of the folder comes without the space, in the root it's the one of the space
    const [spaceId] = resource.id.split('!')
    const isInRoot = !folder || spaceId.endsWith(`$${folder.id}`)
    return {
      id: resource.id,
      at: times.recordedTime,
      folderId: isInRoot ? null : `${spaceId}!${folder.id}`,
      isPage: isIndexFile({ name: resource.name, isFolder: false })
    }
  }

  async function loadChanges(spaceId: string, limit: number, signal: AbortSignal) {
    const activities = await graphAuthenticated.activities.listActivities(
      `itemid:${spaceId} AND depth:-1 AND limit:${limit} AND sort:desc`,
      { signal }
    )
    changesPerSpace.set(spaceId, {
      ...summarizeChanges(activities.map(getChange).filter(Boolean)),
      cutOffAt: activities.length >= limit ? activities.at(-1).times.recordedTime : null
    })
  }

  /** The folders with a page. */
  async function loadPageIds(resources: Resource[]) {
    const parents = resources.filter(({ isFolder }) => isFolder).map(({ id }) => `parentid:"${id}"`)
    if (!parents.length) {
      return new Set<string>()
    }
    const names = indexFileNames.map((name) => `name:"${name}"`)
    const term = `(${parents.join(' OR ')}) AND (${names.join(' OR ')})`
    // there can be one of each name in a folder
    const limit = parents.length * names.length
    const { values } = await search(term, limit, { includeHidden: true })
    return new Set(values.map(({ data }) => (data as Resource).parentFolderId))
  }

  async function loadOpened(signal: AbortSignal): Promise<RecentAction[]> {
    // without the file there is still what the user edited
    const entries = await readOpened(signal).catch((error): RecentEntry[] => {
      console.error(error)
      return []
    })
    return [...getUnsavedOpened(), ...entries].map((entry) => ({ ...entry, action: 'opened' }))
  }

  async function getRecent() {
    const changes = [...changesPerSpace.values()]
    const edited = changes.flatMap(({ actions }) => actions)
    const counts = new Map(edited.filter(({ count }) => count).map(({ id, count }) => [id, count]))
    const listed = mergeRecentEntries([...edited, ...opened])
      .slice(0, maxResources)
      .map((action) => ({ ...action, count: counts.get(action.id) }))
    const listedIds = new Set(listed.map(({ id }) => id))
    const unlisted = mergeRecentEntries(changes.flatMap(({ bulk }) => bulk))
      .filter(({ id }) => !listedIds.has(id))
      .slice(0, maxResources)

    const oldest =
      listed.length < maxResources ? Date.now() - maxSpaceAge : Date.parse(listed.at(-1).at)
    incompleteSpaceIds = [...changesPerSpace]
      .filter(([, { cutOffAt }]) => cutOffAt && Date.parse(cutOffAt) > oldest)
      .map(([id]) => id)

    // one request for all of them, it leaves out what is gone
    const all = [...listed, ...unlisted]
    const ids = all.map(({ id }) => `id:"${id}"`).join(' OR ')
    const { values } = await search(ids, all.length, { includeHidden: true })
    const resources = values
      .map(({ data }) => data as SearchResource)
      // the activities don't tell if a folder further up is hidden
      .filter(({ path }) => !path.split('/').some((name) => isHiddenResource({ name })))
    return {
      resources,
      actions: new Map(all.map((action) => [action.id, action])),
      /** Got changed along with many others, only worth showing when looking for their type. */
      bulkIds: new Set(unlisted.map(({ id }) => id)),
      pageIds: await loadPageIds(resources)
    }
  }

  const loadTask = useTask(function* (signal) {
    changesPerSpace.clear()
    const [openedActions] = yield* call(
      Promise.all([
        loadOpened(signal),
        // a list without one of the spaces is better than none
        Promise.allSettled(
          getActiveSpaces().map(({ id }) => loadChanges(id, activitiesPerSpace, signal))
        )
      ])
    )
    opened = openedActions
    return yield* call(getRecent())
  }).restartable()

  /** Looks further back where needed, takes seconds in busy spaces. Null if the list is complete. */
  const loadOlderTask = useTask(function* (signal) {
    if (!incompleteSpaceIds.length) {
      return null
    }
    yield Promise.allSettled(
      incompleteSpaceIds.map((id) => loadChanges(id, maxActivitiesPerSpace, signal))
    )
    return yield* call(getRecent())
  }).restartable()

  return { loadTask, loadOlderTask }
}

export type RecentResources = Awaited<
  ReturnType<ReturnType<typeof useRecentResources>['loadTask']['perform']>
>
