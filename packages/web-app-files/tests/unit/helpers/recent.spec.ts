import { mock } from 'vitest-mock-extended'
import { Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  createRecentEntry,
  getRecentPeriod,
  getRecentType,
  mergeRecentEntries,
  parseRecentFile
} from '../../../src/helpers/recent'

const at = '2026-12-27T10:00:00.000Z'

describe('recent', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(at))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  describe('parseRecentFile', () => {
    it('keeps valid entries only', () => {
      const content = JSON.stringify({ opened: [{ id: 'a', at }, { id: 'b' }, null, { at }] })
      expect(parseRecentFile(content)).toEqual({ opened: [{ id: 'a', at }] })
    })
    it.each(['', 'broken', 'null', '[]', '{"opened":1}'])('starts anew for "%s"', (content) => {
      expect(parseRecentFile(content)).toEqual({ opened: [] })
    })
  })

  describe('mergeRecentEntries', () => {
    it('lists each resource once with its latest entry, newest first', () => {
      const entries = [
        { id: 'a', at: '2026-12-27T08:00:00Z' },
        { id: 'b', at: '2026-12-27T09:00:00Z' },
        { id: 'a', at: '2026-12-27T10:00:00Z' }
      ]
      expect(mergeRecentEntries(entries)).toEqual([entries[2], entries[1]])
    })
  })

  it.each([
    { extension: 'ocnote', expected: 'page' },
    { extension: 'DOCX', expected: 'document' },
    { extension: 'csv', expected: 'spreadsheet' },
    { extension: 'svg', expected: 'image' },
    { extension: 'zip', expected: undefined },
    { extension: '', isFolder: true, expected: 'folder' },
    { extension: '', isFolder: true, hasPage: true, expected: 'page' }
  ])(
    '$extension is of type $expected',
    ({ extension, isFolder = false, hasPage = false, expected }) => {
      expect(getRecentType({ extension, isFolder }, hasPage)).toBe(expected)
    }
  )

  describe('createRecentEntry', () => {
    const personal = mock<SpaceResource>({ driveType: 'personal' })
    const share = mock<SpaceResource>({ driveType: 'share' })
    function getResource(data: Partial<Resource>) {
      return { fileId: 'file', parentFolderId: 'folder', isFolder: false, ...data } as Resource
    }

    it('remembers a file', () => {
      const resource = getResource({ name: 'a.txt', path: '/a.txt' })
      expect(createRecentEntry(personal, resource)).toEqual({ id: 'file', at })
    })
    it('remembers the folder of an index file', () => {
      const resource = getResource({ name: '_index.ocnote', path: '/garden/_index.ocnote' })
      expect(createRecentEntry(personal, resource)).toEqual({ id: 'folder', at })
    })
    it('remembers a received folder', () => {
      const resource = getResource({ name: 'shared', path: '/', isFolder: true })
      expect(createRecentEntry(share, resource)).toEqual({ id: 'file', at })
    })
    it.each([
      { reason: 'the space itself', name: 'Personal', path: '/', isFolder: true },
      { reason: 'the page of a space', name: '_index.ocnote', path: '/_index.ocnote' },
      { reason: 'a hidden file', name: '.recent.json', path: '/.recent.json' },
      { reason: 'a file in a vault', name: 'a.txt', path: '/v/a.txt', isInVault: true }
    ])('leaves out $reason', (data) => {
      expect(createRecentEntry(personal, getResource(data))).toBeNull()
    })
  })

  it.each([
    { days: 0, expected: 'today' },
    { days: 1, expected: 'yesterday' },
    { days: 6, expected: 'week' },
    { days: 7, expected: 'older' }
  ])('knows the period $expected', ({ days, expected }) => {
    const date = new Date(Date.parse(at) - days * 24 * 60 * 60_000)
    expect(getRecentPeriod(date.toISOString())).toBe(expected)
  })
})
