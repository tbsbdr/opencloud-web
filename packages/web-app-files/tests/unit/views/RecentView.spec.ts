import { flushPromises } from '@vue/test-utils'
import { mock } from 'vitest-mock-extended'
import { useTask } from 'vue-concurrency'
import { SearchResource, SpaceResource } from '@opencloud-eu/web-client'
import {
  NoContentMessage,
  ResourceTable,
  ResourceTiles,
  useMessages,
  AppLoadingSpinner
} from '@opencloud-eu/web-pkg'
import {
  defaultComponentMocks,
  defaultPlugins,
  RouteLocation,
  shallowMount
} from '@opencloud-eu/web-test-helpers'
import RecentView from '../../../src/views/RecentView.vue'
import { useRecentResources } from '../../../src/composables/recent'
import { RecentAction } from '../../../src/helpers/recentChanges'

vi.mock('../../../src/composables/recent')

const now = new Date('2026-06-15T12:00:00')
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60_000).toISOString()

type Recent = Partial<RecentAction> & {
  id: string
  days: number
  parentFolderId?: string
  page?: boolean
  bulk?: boolean
}

function getResult(recent: Recent[]) {
  return {
    resources: recent.map(({ id, parentFolderId }) => {
      const [, extension = ''] = id.split('.')
      const isFolder = !extension
      return mock<SearchResource>({
        id,
        name: id,
        path: `/${id}`,
        extension,
        isFolder,
        parentFolderId
      })
    }),
    actions: new Map(
      recent.map(({ id, days, action = 'opened', count }) => [
        id,
        { id, action, count, at: daysAgo(days) }
      ])
    ),
    bulkIds: new Set(recent.filter(({ bulk }) => bulk).map(({ id }) => id)),
    pageIds: new Set(recent.filter(({ page }) => page).map(({ id }) => id))
  }
}

async function getWrapper(
  recent: Recent[] = [],
  {
    error,
    type,
    hasPersonalSpace = true,
    loadOlder = () => Promise.resolve(null)
  }: {
    error?: Error
    type?: string
    hasPersonalSpace?: boolean
    loadOlder?: () => Promise<Recent[] | null>
  } = {}
) {
  type Tasks = ReturnType<typeof useRecentResources>
  vi.mocked(useRecentResources).mockImplementation(() => ({
    loadTask: useTask(function* () {
      yield Promise.resolve()
      if (error) {
        throw error
      }
      return getResult(recent)
    }) as Tasks['loadTask'],
    loadOlderTask: useTask(function* () {
      const older: Recent[] | null = yield loadOlder()
      return older && getResult(older)
    }) as Tasks['loadOlderTask']
  }))
  const mocks = defaultComponentMocks({
    currentRoute: mock<RouteLocation>({ query: { q_type: type } })
  })
  const personalSpace = mock<SpaceResource>({ driveType: 'personal', isOwner: () => true })
  const spacesState = { spaces: hasPersonalSpace ? [personalSpace] : [] }
  const wrapper = shallowMount(RecentView, {
    global: {
      plugins: defaultPlugins({ piniaOptions: { stubActions: false, spacesState } }),
      mocks,
      provide: mocks,
      stubs: {
        RecentTypeFilter: false,
        AppBar: { template: '<div><slot name="actions" /></div>' }
      },
      renderStubDefaultSlot: true
    }
  })
  await flushPromises()
  const getIds = (component: typeof ResourceTiles | typeof ResourceTable) =>
    wrapper
      .findAllComponents(component as typeof ResourceTable)
      .map((list) => list.props('resources').map(({ id }) => id))
  return { wrapper, mocks, getIds }
}

describe('RecentView', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the latest five as tiles and the others per period', async () => {
    const { wrapper, getIds } = await getWrapper([
      { id: 'old.txt', days: 20 },
      { id: 'yesterday.txt', days: 1 },
      { id: 'week.txt', days: 3 },
      { id: 'today.txt', days: 0.04 },
      ...['e', 'd', 'c', 'b', 'a'].map((name, index) => ({
        id: `${name}.txt`,
        days: 0.006 - index * 0.001
      }))
    ])
    expect(getIds(ResourceTiles)).toEqual([['a.txt', 'b.txt', 'c.txt', 'd.txt', 'e.txt']])
    expect(getIds(ResourceTable)).toEqual([
      ['today.txt'],
      ['yesterday.txt'],
      ['week.txt'],
      ['old.txt']
    ])
    expect(wrapper.findAll('h2').map((heading) => heading.text())).toEqual([
      'Continue where you left off',
      'Today',
      'Yesterday',
      'Last 7 days',
      'Older'
    ])
  })
  it('shows a hint if there is nothing', async () => {
    const { wrapper } = await getWrapper()
    expect(wrapper.findComponent(NoContentMessage).exists()).toBe(true)
    expect(wrapper.findComponent(ResourceTiles).exists()).toBe(false)
  })
  it('leaves the start page to the redirect without a personal space', async () => {
    const { mocks } = await getWrapper([], { hasPersonalSpace: false })
    expect(mocks.$router.replace).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'files-spaces-generic' })
    )
  })
  it('adds older ones once they are there', async () => {
    let resolve: (older: Recent[]) => void
    const loadOlder = () => new Promise<Recent[]>((r) => (resolve = r))
    const { getIds } = await getWrapper([{ id: 'a.pdf', days: 1 }], { loadOlder })
    expect(getIds(ResourceTiles)).toEqual([['a.pdf']])
    resolve([
      { id: 'a.pdf', days: 1 },
      { id: 'b.pdf', days: 2 }
    ])
    await flushPromises()
    expect(getIds(ResourceTiles)).toEqual([['a.pdf', 'b.pdf']])
  })
  it('does not say that there is nothing as long as older ones are loading', async () => {
    const { wrapper } = await getWrapper([], { loadOlder: () => new Promise(() => {}) })
    expect(wrapper.findComponent(NoContentMessage).exists()).toBe(false)
    expect(wrapper.findComponent(AppLoadingSpinner).exists()).toBe(true)
  })
  it('keeps the list if older ones fail to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { getIds } = await getWrapper([{ id: 'a.pdf', days: 1 }], {
      loadOlder: () => Promise.reject(new Error('older'))
    })
    expect(getIds(ResourceTiles)).toEqual([['a.pdf']])
    expect(useMessages().showErrorMessage).not.toHaveBeenCalled()
  })
  it('narrows them down to a type', async () => {
    const recent = [
      { id: 'a.pdf', days: 1 },
      { id: 'b.ocnote', days: 2 },
      { id: 'c.docx', days: 3 },
      { id: 'garden', days: 4, page: true }
    ]
    const { getIds } = await getWrapper(recent, { type: 'page' })
    expect(getIds(ResourceTiles)).toEqual([['b.ocnote', 'garden']])
  })
  it('shows what was uploaded with many others only for its type', async () => {
    const recent = [
      { id: 'folder', days: 1, action: 'edited' as const, count: 12 },
      { id: 'a.pdf', days: 1, bulk: true }
    ]
    expect((await getWrapper(recent)).getIds(ResourceTiles)).toEqual([['folder']])
    expect((await getWrapper(recent, { type: 'pdf' })).getIds(ResourceTiles)).toEqual([['a.pdf']])
  })
  it.each([
    { current: undefined, expected: 'pdf' },
    { current: 'page', expected: 'pdf' },
    { current: 'pdf', expected: undefined }
  ])('switches from type $current to $expected with a click', async ({ current, expected }) => {
    const { wrapper, mocks } = await getWrapper([], { type: current })
    const buttons = wrapper.findAll('.files-recent-type')
    const pressed = buttons.filter((button) => button.attributes('aria-pressed') === 'true')
    expect(pressed.length).toBe(current ? 1 : 0)
    await buttons.find((button) => button.text() === 'PDFs').trigger('click')
    await flushPromises()
    expect(mocks.$router.replace).toHaveBeenCalledWith(
      expect.objectContaining({ query: { q_type: expected } })
    )
  })
  it.each([
    { reason: 'it has a page', data: { page: true }, isShown: true },
    { reason: 'many items in it got changed', data: { count: 12 }, isShown: true },
    { reason: 'it only got opened or created', data: {}, isShown: false }
  ])('shows a folder: $isShown, $reason', async ({ data, isShown }) => {
    const { getIds } = await getWrapper([
      { id: 'a.pdf', days: 1 },
      { id: 'folder', days: 2, ...data }
    ])
    expect(getIds(ResourceTiles)).toEqual([isShown ? ['a.pdf', 'folder'] : ['a.pdf']])
  })
  it('shows a message after an error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await getWrapper([], { error: new Error() })
    expect(useMessages().showErrorMessage).toHaveBeenCalledOnce()
  })
})
