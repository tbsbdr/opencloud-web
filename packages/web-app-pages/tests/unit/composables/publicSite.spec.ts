import { describe, expect, it } from 'vitest'
import { parsePropfind } from '../../../src/composables/publicSite'

describe('parsePropfind', () => {
  it('maps public DAV hrefs to paths relative to the link root', () => {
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
