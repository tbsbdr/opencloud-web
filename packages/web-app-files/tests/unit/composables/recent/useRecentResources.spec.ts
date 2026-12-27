import { mock } from 'vitest-mock-extended'
import { SearchResource, SpaceResource } from '@opencloud-eu/web-client'
import type { Activity } from '@opencloud-eu/web-client/graph/generated'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useRecentResources } from '../../../../src/composables/recent'
import { useRecentFile } from '../../../../src/composables/recent/useRecentFile'

vi.mock('../../../../src/composables/recent/useRecentFile')

const now = Date.now()
const minutesAgo = (minutes: number) => new Date(now - minutes * 60_000).toISOString()

function getSpace(id: string, days = 0, driveType = 'project') {
  return mock<SpaceResource>({
    id,
    driveType,
    disabled: false,
    mdate: minutesAgo(days * 24 * 60),
    isOwner: () => true
  })
}
function getActivity(name: string, minutes: number, { userId = 'me', ...variables } = {}) {
  return {
    template: {
      message: '',
      variables: {
        user: { id: userId },
        resource: { id: `p$s!${name}`, name },
        folder: { id: 'dir' },
        ...variables
      }
    },
    times: { recordedTime: minutesAgo(minutes) }
  } as unknown as Activity
}

const getLimit = (query: string) => Number(query.match(/limit:(\d+)/)[1])

async function load({
  spaces = [getSpace('p$s')],
  activities = [] as Activity[],
  opened = [] as { id: string; at: string }[],
  missing = [] as string[],
  pageOf = '',
  folderPath = ''
} = {}) {
  const readOpened = vi.fn().mockResolvedValue(opened)
  vi.mocked(useRecentFile).mockReturnValue({ readOpened, addOpened: vi.fn() })
  const mocks = defaultComponentMocks()
  const { activities: activitiesClient, search } = mocks.$clientService.graphAuthenticated
  const listActivities = vi
    .mocked(activitiesClient.listActivities)
    .mockImplementation((query) => Promise.resolve(activities.slice(0, getLimit(query))))
  const queryResources = vi.mocked(search.queryResources).mockImplementation((query) => {
    if (query.includes('parentid:')) {
      const resources = pageOf ? [{ id: 'index', parentFolderId: pageOf }] : []
      return Promise.resolve({ resources: resources as SearchResource[], totalResults: null })
    }
    const ids = [...query.matchAll(/id:"([^"]+)"/g)].map(([, id]) => id)
    const resources = ids
      .filter((id) => !missing.includes(id))
      .map((id) => ({ id, name: id, path: `${folderPath}/${id}`, isFolder: id.endsWith('dir') }))
    return Promise.resolve({ resources: resources as SearchResource[], totalResults: null })
  })
  let result: ReturnType<typeof useRecentResources>
  getComposableWrapper(() => (result = useRecentResources()), {
    mocks,
    provide: mocks,
    pluginOptions: {
      piniaOptions: { spacesState: { spaces }, userState: { user: { id: 'me' } as never } }
    }
  })
  const { resources, actions, bulkIds, pageIds } = await result.loadTask.perform()
  const items = resources.map(({ id }) => actions.get(id))
  const older = await result.loadOlderTask.perform()
  return {
    items,
    bulkIds,
    pageIds,
    older: older && older.resources.map(({ id }) => older.actions.get(id)),
    olderBulkIds: older?.bulkIds,
    limits: listActivities.mock.calls.map(([query]) => getLimit(query)),
    listActivities,
    queryResources
  }
}

describe('useRecentResources', () => {
  it('lists opened and edited files, the latest action counts', async () => {
    const { items, queryResources } = await load({
      activities: [getActivity('a', 1), getActivity('b', 30)],
      opened: [
        { id: 'p$s!b', at: minutesAgo(5) },
        { id: 'p$s!a', at: minutesAgo(10) }
      ]
    })
    expect(items).toEqual([
      { id: 'p$s!a', action: 'edited', at: minutesAgo(1) },
      { id: 'p$s!b', action: 'opened', at: minutesAgo(5) }
    ])
    expect(queryResources).toHaveBeenCalledOnce()
  })
  it('leaves out what others did, shares and hidden files', async () => {
    const { items, queryResources } = await load({
      activities: [
        getActivity('other', 1, { userId: 'other' }),
        getActivity('shared', 2, { sharee: {} } as never),
        getActivity('.recent.json', 3)
      ]
    })
    expect(items).toEqual([])
    expect(queryResources).not.toHaveBeenCalled()
  })
  it('leaves out what is in a hidden folder', async () => {
    const activities = [getActivity('a', 1)]
    expect((await load({ activities, folderPath: '/.pages/sub' })).items).toEqual([])
    expect((await load({ activities, folderPath: '/pages/sub' })).items.length).toBe(1)
  })
  it('shows the folder for its page', async () => {
    const { items } = await load({ activities: [getActivity('_index.ocnote', 1)] })
    expect(items).toEqual([{ id: 'p$s!dir', action: 'edited', at: minutesAgo(1) }])
  })
  it('knows which folders have a page', async () => {
    const opened = [{ id: 'p$s!dir', at: minutesAgo(1) }]
    expect([...(await load({ opened, pageOf: 'p$s!dir' })).pageIds]).toEqual(['p$s!dir'])
    expect([...(await load({ opened })).pageIds]).toEqual([])
  })
  it('lists a hundred at most', async () => {
    const activities = Array.from({ length: 120 }, (_, i) => getActivity(`${i}`, i * 11))
    const { items } = await load({ activities })
    expect(items.length).toBe(100)
  })
  it('gets to what was before a big upload', async () => {
    const upload = Array.from({ length: 200 }, (_, i) => getActivity(`${i}`, i / 100))
    const { items, bulkIds, older, olderBulkIds, limits } = await load({
      activities: [...upload, getActivity('before', 60)]
    })
    const getListed = (all: typeof items, bulk: Set<string>) =>
      all.filter(({ id }) => !bulk.has(id)).map(({ id, count }) => [id, count])
    expect(getListed(items, bulkIds)).toEqual([['p$s!dir', 200]])
    expect(bulkIds.size).toBe(20)
    expect(getListed(older, olderBulkIds)).toEqual([
      ['p$s!dir', 200],
      ['p$s!before', undefined]
    ])
    expect(limits).toEqual([200, 2000])
  })
  describe('changes of others', () => {
    const getOthers = (length: number, minutes: number) =>
      Array.from({ length }, (_, i) => getActivity(`${i}`, i * minutes, { userId: 'other' }))

    it('do not push out what the user did', async () => {
      const { items, older } = await load({
        activities: [...getOthers(1500, 1), getActivity('mine', 1600)]
      })
      expect(items).toEqual([])
      expect(older.map(({ id }) => id)).toEqual(['p$s!mine'])
    })
    it('do not matter if they go back far enough', async () => {
      const { older, limits } = await load({ activities: getOthers(300, 24 * 60) })
      expect(older).toBeNull()
      expect(limits).toEqual([200])
    })
    it('do not matter if the list is full of newer entries', async () => {
      const opened = Array.from({ length: 100 }, (_, i) => ({ id: `p$s!o${i}`, at: minutesAgo(1) }))
      const { limits } = await load({ activities: getOthers(300, 1), opened })
      expect(limits).toEqual([200])
    })
  })
  it('leaves out what is gone', async () => {
    const { items } = await load({
      activities: [getActivity('a', 1), getActivity('b', 2)],
      missing: ['p$s!a']
    })
    expect(items.map(({ id }) => id)).toEqual(['p$s!b'])
  })
  it('asks only for spaces with recent changes, ten at most', async () => {
    const spaces = [getSpace('old', 31), ...Array.from({ length: 12 }, (_, i) => getSpace(`${i}`))]
    const { listActivities } = await load({ spaces })
    expect(listActivities).toHaveBeenCalledTimes(10)
    expect(listActivities.mock.calls.some(([query]) => query.includes('itemid:old'))).toBe(false)
  })
})
