import type { Resource } from '@opencloud-eu/web-client'
import { normalizePath } from './path'

/** A file or folder of a published website, with the parts of a resource that are known about it. */
export type WebsiteEntry = Pick<Resource, 'name' | 'path' | 'fileId' | 'isFolder' | 'extension'> & {
  /** HTTP date */
  modified: string
}

export const websiteRouteName = 'pages-website'

/** Names of the query items that change how a website looks. */
export const websiteQuery = { title: 'title', navigation: 'nav', updated: 'updated' } as const

export const propfindBody = `<?xml version="1.0"?>
<d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">
  <d:prop><d:resourcetype/><d:getlastmodified/><oc:fileid/></d:prop>
</d:propfind>`

/** By name only, those of the two namespaces don't collide. */
function findElements(parent: Document | Element, name: string) {
  return Array.from(parent.getElementsByTagName('*')).filter(
    ({ tagName }) => tagName.split(':').pop() === name
  )
}

function getText(parent: Element, name: string) {
  return findElements(parent, name)[0]?.textContent ?? ''
}

/** Reads the answer to `propfindBody`, with paths relative to the root of the link. */
export function parsePropfind(xml: string, token: string): WebsiteEntry[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const prefix = `/public-files/${token}`
  return findElements(doc, 'response').map((response) => {
    const href = getText(response, 'href')
    const path = normalizePath(decodeURIComponent(href.slice(href.indexOf(prefix) + prefix.length)))
    const name = path.split('/').pop()
    const isFolder = findElements(response, 'collection').length > 0
    return {
      path,
      name,
      isFolder,
      extension: !isFolder && name.includes('.') ? name.split('.').pop() : '',
      fileId: getText(response, 'fileid'),
      modified: getText(response, 'getlastmodified')
    }
  })
}

export function getWebsitePageName({ name, extension }: WebsiteEntry) {
  return extension ? name.slice(0, -extension.length - 1) : name
}
