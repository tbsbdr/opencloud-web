import type { SpaceResource } from '@opencloud-eu/web-client'
import type { WebDAV } from '@opencloud-eu/web-client/webdav'

/**
 * Finds a file wherever it is in its space by now, fails with a 404 if it is gone. The request for
 * the root of the space makes the client look up the path, also the one inside of a received share.
 */
export function getFileById(webdav: WebDAV, space: SpaceResource, fileId: string) {
  return webdav.getFileInfo(space, { path: '', fileId })
}
