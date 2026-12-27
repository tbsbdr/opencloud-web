import { mock } from 'vitest-mock-extended'
import { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { publishResourceOpened, useResourcesStore } from '@opencloud-eu/web-pkg'
import { createTestingPinia } from '@opencloud-eu/web-test-helpers'
import { getUnsavedOpened, useRecentlyOpened } from '../../../../src/composables/recent'
import { useRecentFile } from '../../../../src/composables/recent/useRecentFile'

vi.mock('../../../../src/composables/recent/useRecentFile')

const addOpened = vi.fn()
const space = mock<SpaceResource>({ driveType: 'personal' })

function open(id: string, { isFolder = false, driveType = 'personal' } = {}) {
  const resource = { id, fileId: id, name: id, path: `/dir/${id}`, isFolder } as Resource
  publishResourceOpened({ space: driveType === 'personal' ? space : mock({ driveType }), resource })
}
function getSavedIds() {
  return addOpened.mock.calls.map(([entries]) => entries.map(({ id }: { id: string }) => id))
}

describe('useRecentlyOpened', () => {
  let unsubscribe: () => void
  beforeEach(() => {
    vi.useFakeTimers()
    createTestingPinia()
    useResourcesStore().resources = [{ name: '_index.ocnote', isFolder: false } as Resource]
    addOpened.mockReset().mockResolvedValue(undefined)
    vi.mocked(useRecentFile).mockReturnValue({ addOpened, readOpened: vi.fn() })
    unsubscribe = useRecentlyOpened().subscribe()
  })
  afterEach(() => {
    unsubscribe()
    vi.useRealTimers()
  })

  it('writes several openings at once', async () => {
    open('a')
    await vi.advanceTimersByTimeAsync(5000)
    open('b')
    expect(getUnsavedOpened().map(({ id }) => id)).toEqual(['b', 'a'])
    await vi.advanceTimersByTimeAsync(10_000)
    expect(getSavedIds()).toEqual([['b', 'a']])
    expect(getUnsavedOpened()).toEqual([])
  })
  it('leaves out folders on the way', async () => {
    open('way', { isFolder: true })
    await vi.advanceTimersByTimeAsync(1000)
    open('goal', { isFolder: true })
    await vi.advanceTimersByTimeAsync(20_000)
    expect(getSavedIds()).toEqual([['goal']])
  })
  it('leaves out folders without a page', async () => {
    useResourcesStore().resources = []
    open('folder', { isFolder: true })
    await vi.advanceTimersByTimeAsync(20_000)
    expect(addOpened).not.toHaveBeenCalled()
  })
  it('does not count loading again as opening', async () => {
    open('a')
    await vi.advanceTimersByTimeAsync(20_000)
    open('a')
    await vi.advanceTimersByTimeAsync(20_000)
    expect(getSavedIds()).toEqual([['a']])
  })
  it('ignores public links', async () => {
    open('a', { driveType: 'public' })
    await vi.advanceTimersByTimeAsync(20_000)
    expect(addOpened).not.toHaveBeenCalled()
  })
  it('writes right away when the user leaves the tab', async () => {
    open('a')
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(0)
    expect(getSavedIds()).toEqual([['a']])
  })
  it('keeps what could not be written for the next time', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    addOpened.mockRejectedValueOnce(new Error())
    open('a')
    await vi.advanceTimersByTimeAsync(10_000)
    open('b')
    await vi.advanceTimersByTimeAsync(10_000)
    expect(getSavedIds()).toEqual([['a'], ['b', 'a']])
  })
})
