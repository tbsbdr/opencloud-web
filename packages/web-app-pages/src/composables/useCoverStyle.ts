import { computed, ref, unref, watch } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { usePreviewService } from '@opencloud-eu/web-pkg'
import { getCoverStyle } from '../helpers/pageProperties'

/** Shows the cover of a page as background, or the preview of a file that has none. */
export function useCoverStyle({
  space,
  cover,
  file,
  dimensions
}: {
  space: () => SpaceResource
  cover: () => string | undefined
  file: () => Resource | undefined
  dimensions: [number, number]
}) {
  const previewService = usePreviewService()
  const ownStyle = computed(() => getCoverStyle(cover()))

  const previewUrl = ref('')
  watch(
    () => (unref(ownStyle) ? undefined : file()),
    async (resource, _old, onCleanup) => {
      const controller = new AbortController()
      onCleanup(() => controller.abort())
      previewUrl.value = ''
      // the server can't read what is in a vault
      if (!resource || resource.isInVault) {
        return
      }
      const { signal } = controller
      try {
        const url = await previewService.loadPreview(
          { space: space(), resource, dimensions, processor: 'fit' },
          true,
          true,
          signal
        )
        if (!signal.aborted) {
          previewUrl.value = url ?? ''
        }
      } catch (error) {
        if (!signal.aborted) {
          console.error(error)
        }
      }
    },
    { immediate: true }
  )

  const coverStyle = computed(
    () =>
      unref(ownStyle) ??
      (unref(previewUrl) ? { backgroundImage: `url("${unref(previewUrl)}")` } : null)
  )

  return { coverStyle }
}
