import { ref } from 'vue'
import { useGettext } from 'vue3-gettext'
import { SpaceResource, urlJoin } from '@opencloud-eu/web-client'
import { useClientService, useMessages } from '@opencloud-eu/web-pkg'
import type { PageMeta } from '../helpers/folderMeta'
import { assetsPath, useAssetsFolder } from './useAssetsFolder'
import { useCoverStyle } from './useCoverStyle'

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
  const { ensureAssetsFolder } = useAssetsFolder()

  const { coverStyle } = useCoverStyle({ space, cover: () => meta().cover })

  const isUploading = ref(false)
  async function uploadCover(file: File) {
    isUploading.value = true
    try {
      await ensureAssetsFolder(space())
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
