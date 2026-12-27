import { RecentChange, summarizeChanges } from '../../../src/helpers/recentChanges'

const start = Date.parse('2026-12-27T10:00:00Z')
const at = (seconds: number) => new Date(start - seconds * 1000).toISOString()

function getChange(id: string, seconds: number, data: Partial<RecentChange> = {}): RecentChange {
  return { id, at: at(seconds), folderId: 'folder', isPage: false, ...data }
}
/** One after the other, the first one is the latest. */
function getUpload(count: number, seconds = 0, folderId: string | null = 'folder') {
  return Array.from({ length: count }, (_, i) =>
    getChange(`${folderId}-${i}`, seconds + i, { folderId })
  )
}

describe('summarizeChanges', () => {
  it('lists a few changes one by one', () => {
    const { actions, bulk } = summarizeChanges(getUpload(9))
    expect(actions.length).toBe(9)
    expect(actions[0]).toEqual({ id: 'folder-0', at: at(0), action: 'edited' })
    expect(bulk).toEqual([])
  })
  it('lists the folder for many changes at once', () => {
    const { actions, bulk } = summarizeChanges([...getUpload(10), getChange('before', 3600)])
    expect(actions).toEqual([
      { id: 'folder', at: at(0), action: 'edited', count: 10 },
      { id: 'before', at: at(3600), action: 'edited' }
    ])
    expect(bulk.length).toBe(10)
  })
  it('counts an item with several changes once', () => {
    const upload = getUpload(9)
    const { actions } = summarizeChanges([upload[0], ...upload])
    expect(actions.some(({ count }) => count)).toBe(false)
  })
  it('does not mix up changes with pauses in between', () => {
    const { actions } = summarizeChanges([...getUpload(6), ...getUpload(9, 3600, 'folder')])
    expect(actions.some(({ count }) => count)).toBe(false)
  })
  it('lists the topmost folder of an uploaded tree', () => {
    const { actions } = summarizeChanges([
      ...getUpload(6, 0, 'sub1'),
      getChange('sub1', 6, { folderId: 'tree' }),
      ...getUpload(6, 7, 'sub2'),
      getChange('sub2', 13, { folderId: 'tree' }),
      getChange('tree', 14, { folderId: 'existing' })
    ])
    expect(actions).toEqual([{ id: 'tree', at: at(0), action: 'edited', count: 14 }])
  })
  it('lists the folder that many small folders got added to', () => {
    const { actions } = summarizeChanges(
      ['a', 'b', 'c', 'd'].flatMap((name, i) => [
        ...getUpload(3, i * 10, name),
        getChange(name, i * 10 + 5, { folderId: 'existing' })
      ])
    )
    expect(actions).toEqual([{ id: 'existing', at: at(0), action: 'edited', count: 16 }])
  })
  it('copes with big files and thousands of changes', () => {
    const slow = Array.from({ length: 12 }, (_, i) => getChange(`${i}`, i * 300))
    expect(summarizeChanges(slow).actions).toEqual([expect.objectContaining({ count: 12 })])
    expect(summarizeChanges(getUpload(5000)).actions).toEqual([
      expect.objectContaining({ id: 'folder', count: 5000 })
    ])
  })
  it('does not run in circles', () => {
    const changes = [getChange('a', 0, { folderId: 'b' }), getChange('b', 1, { folderId: 'a' })]
    expect(summarizeChanges(changes).actions.length).toBe(2)
  })
  it('keeps what changed elsewhere during an upload', () => {
    const upload = getUpload(10)
    const { actions } = summarizeChanges([
      upload[0],
      getChange('note', 0.5, { folderId: 'other' }),
      ...upload.slice(1)
    ])
    expect(actions.map(({ id }) => id)).toEqual(['folder', 'note'])
  })
  it('lists the latest file for the root of a space', () => {
    const { actions } = summarizeChanges(getUpload(12, 0, null))
    expect(actions).toEqual([{ id: 'null-0', at: at(0), action: 'edited', count: 12 }])
  })
  it('lists the folder for its page', () => {
    const { actions } = summarizeChanges([
      getChange('index', 0, { isPage: true }),
      getChange('index-of-space', 1, { isPage: true, folderId: null })
    ])
    expect(actions).toEqual([{ id: 'folder', at: at(0), action: 'edited' }])
  })
})
