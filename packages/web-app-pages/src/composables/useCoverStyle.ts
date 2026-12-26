import { computed, ref, unref, watch } from 'vue'
import { isPublicSpaceResource, Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useClientService, usePreviewService } from '@opencloud-eu/web-pkg'
import { getCoverColor, getCoverFileId } from '../helpers/folderMeta'

/** Shows the cover of a page as background, a color or an image. */
export function useCoverStyle({
  space,
  cover,
  file = () => undefined,
  dimensions = [1920, 1080]
}: {
  space: () => SpaceResource
  cover: () => string | undefined
  /** its preview gets shown if there is no cover */
  file?: () => Resource | undefined
  dimensions?: [number, number]
}) {
  const { webdav } = useClientService()
  const previewService = usePreviewService()

  const imageUrl = ref('')
  watch(
    [() => space().id, () => getCoverFileId(cover()), () => (cover() ? undefined : file())],
    async ([, fileId, resource], _old, onCleanup) => {
      const controller = new AbortController()
      onCleanup(() => controller.abort())
      imageUrl.value = ''
      // a public link only knows paths, and the server can't read what is in a vault
      const canLoad = fileId ? !isPublicSpaceResource(space()) : resource && !resource.isInVault
      if (!canLoad) {
        return
      }
      const { signal } = controller
      try {
        // a small version, photos can have many megabytes. the service keeps it for the next time.
        const url = await previewService.loadPreview(
          {
            space: space(),
            resource: fileId ? await webdav.getFileInfo(space(), { fileId }, { signal }) : resource,
            dimensions,
            processor: 'fit'
          },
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
    const color = getCoverColor(cover())
    if (color) {
      return { backgroundColor: color }
    }
    return unref(imageUrl) ? { backgroundImage: `url("${unref(imageUrl)}")` } : null
  })

  return { coverStyle }
}
