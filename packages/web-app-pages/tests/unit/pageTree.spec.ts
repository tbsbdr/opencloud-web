import { describe, expect, it } from 'vitest'
import { fitWithin, parseMeta, placeInOrder, sortByOrder } from '../../src/composables/pageTree'

const r = (fileId: string, name: string) => ({ fileId, name })

describe('sortByOrder', () => {
  it('keeps manual order, appends unknown items alphabetically, ignores stale ids', () => {
    const items = [r('c', 'Charlie'), r('a', 'Alpha'), r('n2', 'Zulu'), r('n1', 'Bravo')]
    expect(sortByOrder(items, ['gone', 'c', 'a']).map((x) => x.fileId)).toEqual([
      'c',
      'a',
      'n1',
      'n2'
    ])
  })
})

describe('placeInOrder', () => {
  it('moves before and after a target, or to the end', () => {
    expect(placeInOrder(['a', 'b', 'c'], 'c', 'a', 'before')).toEqual(['c', 'a', 'b'])
    expect(placeInOrder(['a', 'b', 'c'], 'a', 'b', 'after')).toEqual(['b', 'a', 'c'])
    expect(placeInOrder(['a', 'b'], 'x', null, 'after')).toEqual(['a', 'b', 'x'])
  })
})

describe('parseMeta', () => {
  it('never throws on broken input', () => {
    expect(parseMeta('{oops')).toEqual({ order: [], pages: {} })
    expect(parseMeta('{"order":[1,"a"],"pages":{"a":{"icon":"📘"}}}')).toEqual({
      order: ['a'],
      pages: { a: { icon: '📘' } }
    })
  })
})

describe('fitWithin', () => {
  it('downscales to the longest edge and never upscales', () => {
    expect(fitWithin(3200, 1600)).toEqual({ width: 1600, height: 800 })
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
  })
})

describe('parsePropfind', () => {
  it('maps public DAV hrefs to paths relative to the link root', async () => {
    const { parsePropfind } = await import('../../src/composables/publicSite')
    const xml = `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">
      <d:response><d:href>/dav/public-files/T0K/</d:href><d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype><oc:fileid>root</oc:fileid></d:prop></d:propstat></d:response>
      <d:response><d:href>/dav/public-files/T0K/Remote%20%26%20Work.ocnote</d:href><d:propstat><d:prop><d:resourcetype/><oc:fileid>p1</oc:fileid><d:getlastmodified>Fri, 25 Dec 2026 10:00:00 GMT</d:getlastmodified></d:prop></d:propstat></d:response>
    </d:multistatus>`
    const [root, page] = parsePropfind(xml, 'T0K')
    expect(root).toMatchObject({ path: '/', isFolder: true, fileId: 'root' })
    expect(page).toMatchObject({
      path: '/Remote & Work.ocnote',
      name: 'Remote & Work.ocnote',
      isFolder: false,
      fileId: 'p1'
    })
  })
})

describe('linksTo', () => {
  it('finds raw and URL-encoded private links', async () => {
    const { linksTo } = await import('../../src/composables/backlinks')
    const id = 'a$b!c'
    expect(linksTo('{"href":"https://x/f/a$b!c"}', id)).toBe(true)
    expect(linksTo('{"href":"https://x/f/a%24b%21c"}', id)).toBe(true)
    expect(linksTo('{"href":"https://x/f/a$b%21c"}', id)).toBe(true)
    expect(linksTo('{"href":"https://x/f/other"}', id)).toBe(false)
  })
})

describe('comments', () => {
  it('parses threads defensively and builds a safe path', async () => {
    const { parseThreads, commentsPath } = await import('../../src/composables/comments')
    expect(
      parseThreads('{"threads":{"a":{"quote":"q","resolved":false,"messages":[]}}}').a.quote
    ).toBe('q')
    expect(parseThreads('not json')).toEqual({})
    expect(parseThreads(null)).toEqual({})
    expect(commentsPath('a$b!c')).toBe('/.pages/comments-a_b_c.json')
  })
})

describe('previewKind', () => {
  it('picks the inline preview by type, falls back to thumbnails', async () => {
    const { previewKind } = await import('../../src/composables/fileCardView')
    expect(previewKind('application/pdf', 'a.pdf')).toBe('pdf')
    expect(previewKind('', 'a.PDF')).toBe('pdf')
    expect(previewKind('video/mp4', 'a.mp4')).toBe('video')
    expect(previewKind('audio/mpeg', 'a.mp3')).toBe('audio')
    expect(previewKind('image/png', 'a.png')).toBe('image')
    expect(
      previewKind(
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'a.docx'
      )
    ).toBe('thumbnail')
  })
})
