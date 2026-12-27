import { computed, ref, unref, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import { HttpError, isPublicSpaceResource, SpaceResource, urlJoin } from '@opencloud-eu/web-client'
import { useClientService, useMessages, usePreviewService } from '@opencloud-eu/web-pkg'
import { getCoverColor, getCoverFileId, PageMeta } from '../helpers/folderMeta'

/** In the root of a space, so a page finds its cover wherever it moves in the space. */
const assetsPath = '/.pages'
const previewDimensions: [number, number] = [1920, 1080]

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
  const previewService = usePreviewService()
  const { showErrorMessage } = useMessages()

  const imageUrl = ref('')
  watch(
    [() => space().id, () => getCoverFileId(meta().cover)],
    async ([, fileId], _old, onCleanup) => {
      const controller = new AbortController()
      onCleanup(() => controller.abort())
      imageUrl.value = ''
      // a public link only knows paths
      if (!fileId || isPublicSpaceResource(space())) {
        return
      }
      const { signal } = controller
      try {
        const resource = await webdav.getFileInfo(space(), { fileId }, { signal })
        // a small version, photos can have many megabytes. the service keeps it for the next time.
        const url = await previewService.loadPreview(
          { space: space(), resource, dimensions: previewDimensions, processor: 'fit' },
          true,
          true,
          signal
        )
        if (!signal.aborted) {
          imageUrl.value = url ?? ''
        }
      } catch (error) {
        // e.g. deleted, or the user only has access to a part of the space
        if (!signal.aborted) {
          console.error(error)
        }
      }
    },
    { immediate: true }
  )

  const coverStyle = computed(() => {
    const color = getCoverColor(meta().cover)
    if (color) {
      return { backgroundColor: color }
    }
    return unref(imageUrl) ? { backgroundImage: `url("${unref(imageUrl)}")` } : null
  })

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
