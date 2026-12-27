import { urlJoin } from '@opencloud-eu/web-client'
import { useConfigStore } from '@opencloud-eu/web-pkg'
import { parsePropfind, propfindBody, WebsiteEntry } from '../helpers/website'

export class PasswordRequiredError extends Error {}

function encodeBase64(text: string) {
  // passwords can have characters that btoa doesn't know
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)))
}

/**
 * Reads the files behind a public link. Not through the WebDAV client, which takes the password
 * from the auth store. That would turn the whole app into the one of the link.
 */
export function usePublicFiles(token: string, getPassword: () => string) {
  const { serverUrl } = useConfigStore()

  async function request(path: string, init: RequestInit = {}) {
    const password = getPassword()
    const encodedPath = path.split('/').map(encodeURIComponent).join('/')
    const url = urlJoin(serverUrl, 'dav/public-files', encodeURIComponent(token), encodedPath)
    const response = await fetch(url, {
      ...init,
      // the session of a signed in user has nothing to do with it
      credentials: 'omit',
      headers: {
        ...init.headers,
        // keeps the browser from asking for the password in its own dialog
        'X-Requested-With': 'XMLHttpRequest',
        ...(password && { Authorization: `Basic ${encodeBase64(`public:${password}`)}` })
      }
    })
    if (response.status === 401) {
      throw new PasswordRequiredError()
    }
    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`)
    }
    return response.text()
  }

  /** The file or folder itself, and what is directly in it. */
  async function list(path: string) {
    const xml = await request(path, {
      method: 'PROPFIND',
      headers: { Depth: '1' },
      body: propfindBody
    })
    const [self, ...children] = parsePropfind(xml, token)
    return { self: self as WebsiteEntry, children }
  }

  return { list, read: (path: string) => request(path) }
}
