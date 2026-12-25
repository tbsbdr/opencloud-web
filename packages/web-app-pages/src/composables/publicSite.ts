/**
 * Read-only access to a published section through its public link. Not through the web-client:
 * its WebDAV client takes the link password from the global auth store, which would switch the
 * whole web app into a public link context.
 */

export interface SiteEntry {
  path: string
  name: string
  isFolder: boolean
  fileId: string
  modified: string
}

const PROPFIND_BODY = `<?xml version="1.0"?>
<d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">
  <d:prop><d:resourcetype/><d:getlastmodified/><oc:fileid/></d:prop>
</d:propfind>`

/** By local name: the DAV and oc names used here don't collide, and not every DOM handles namespaces alike. */
function find(el: Element | Document, name: string) {
  return Array.from(el.getElementsByTagName('*')).filter(
    (e) => (e.localName || e.tagName.split(':').pop()) === name
  )
}

/** Parses a PROPFIND answer into entries with paths relative to the link root. */
export function parsePropfind(xml: string, token: string): SiteEntry[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const prefix = `/dav/public-files/${token}`
  return Array.from(find(doc, 'response')).map((r) => {
    const href = decodeURIComponent(find(r, 'href')[0]?.textContent || '')
    const path = ('/' + href.slice(href.indexOf(prefix) + prefix.length))
      .replace(/\/+/g, '/')
      .replace(/(.)\/$/, '$1')
    return {
      path,
      name: path.split('/').pop() || '',
      isFolder: find(r, 'collection').length > 0,
      fileId: find(r, 'fileid')[0]?.textContent || '',
      modified: find(r, 'getlastmodified')[0]?.textContent || ''
    }
  })
}

export class SiteAuthError extends Error {}

export function usePublicSite(token: string, password: () => string) {
  function url(path: string) {
    return `/dav/public-files/${token}${path.split('/').map(encodeURIComponent).join('/')}`
  }
  async function request(path: string, init: RequestInit = {}) {
    const pw = password()
    const res = await fetch(url(path), {
      ...init,
      headers: {
        ...(init.headers || {}),
        // without it the server answers 401 with a Basic challenge and the browser shows its own login dialog
        'X-Requested-With': 'XMLHttpRequest',
        ...(pw && { Authorization: `Basic ${btoa(`public:${pw}`)}` })
      }
    })
    if (res.status === 401) {
      throw new SiteAuthError('Password required')
    }
    if (!res.ok) {
      throw new Error(`${res.status} ${res.statusText}`)
    }
    return res
  }
  async function list(path: string) {
    const res = await request(path, {
      method: 'PROPFIND',
      headers: { Depth: '1' },
      body: PROPFIND_BODY
    })
    const [self, ...children] = parsePropfind(await res.text(), token)
    return { self, children }
  }
  async function text(path: string) {
    return (await request(path)).text()
  }
  return { list, text }
}
