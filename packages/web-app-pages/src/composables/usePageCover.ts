import { ref } from 'vue'
import { useGettext } from 'vue3-gettext'
import { HttpError, SpaceResource, urlJoin } from '@opencloud-eu/web-client'
import { useClientService, useMessages } from '@opencloud-eu/web-pkg'
import type { PageMeta } from '../helpers/folderMeta'
import { useCoverStyle } from './useCoverStyle'

/** In the root of a space, so a page finds its cover wherever it moves in the space. */
const assetsPath = '/.pages'

/** The cover of a page, a color or an image. */
export function usePageCover({
  space,
  meta,
  decorate
}: {
  space: () => SpaceResource
  meta: () => PageMeta
  decorate: (patch: PageMeta) => Promise<void>
}) {
  const { $gettext } = useGettext()
  const { webdav } = useClientService()
  const { showErrorMessage } = useMessages()

  const { coverStyle } = useCoverStyle({ space, cover: () => meta().cover })

  async function ensureAssetsFolder() {
    try {
      await webdav.createFolder(space(), { path: assetsPath, fetchFolder: false })
    } catch (error) {
      const isThere = error instanceof HttpError && error.statusCode === 405
      if (!isThere) {
        throw error
      }
    }
  }

  const isUploading = ref(false)
  async function uploadCover(file: File) {
    isUploading.value = true
    try {
      await ensureAssetsFolder()
      const image = await webdav.putFileContents(space(), {
        path: urlJoin(assetsPath, `cover-${Date.now()}.${file.name.split('.').pop()}`),
        content: await file.arrayBuffer(),
        overwrite: false
      })
      await decorate({ cover: `file:${image.fileId}` })
    } catch (error) {
      console.error(error)
      showErrorMessage({ title: $gettext('Cover could not be uploaded'), errors: [error] })
    } finally {
      isUploading.value = false
    }
  }

  return { coverStyle, isUploading, uploadCover }
}
