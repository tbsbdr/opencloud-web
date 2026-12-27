import { HttpError, SpaceResource } from '@opencloud-eu/web-client'
import { useClientService } from '@opencloud-eu/web-pkg'

/** In the root of a space, so a page finds what belongs to it wherever it moves in the space. */
export const assetsPath = '/.pages'

export function useAssetsFolder() {
  const { webdav } = useClientService()

  async function ensureAssetsFolder(space: SpaceResource) {
    try {
      await webdav.createFolder(space, { path: assetsPath, fetchFolder: false })
    } catch (error) {
      const isThere = error instanceof HttpError && error.statusCode === 405
      if (!isThere) {
        throw error
      }
    }
  }

  return { ensureAssetsFolder }
}
