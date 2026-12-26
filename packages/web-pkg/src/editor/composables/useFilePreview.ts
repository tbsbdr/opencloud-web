import { onScopeDispose, shallowRef, unref } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  useAppFileHandling,
  useAuthStore,
  useClientService,
  useGetResourceContext,
  useLoadPreview
} from '../../composables'
import { ProcessorType } from '../../services'

export type FilePreviewKind = 'pdf' | 'video' | 'audio' | 'image'

/** A PDF has to be loaded as a whole, everything else streams or comes scaled from the server. */
const maxPdfSize = 100 * 1024 * 1024

/** How a file shows up inside a note, formats without a player only have an image. */
export function getFilePreviewKind(mimeType = ''): FilePreviewKind {
  if (mimeType === 'application/pdf') {
    return 'pdf'
  }
  const [type] = mimeType.split('/')
  return type === 'video' || type === 'audio' ? type : 'image'
}

/** Loads what is needed to show a file inside a note. */
export function useFilePreview() {
  const clientService = useClientService()
  const authStore = useAuthStore()
  const { getResourceContext } = useGetResourceContext()
  const { getUrlForResource, revokeUrl } = useAppFileHandling({ clientService })
  const { loadPreview } = useLoadPreview()

  const preview = shallowRef<{ kind: FilePreviewKind; url: string } | null>(null)
  const hasFailed = shallowRef(false)
  let isDisposed = false

  async function getImageUrl(space: SpaceResource, resource: Resource) {
    const url = await loadPreview({
      space,
      resource,
      dimensions: [960, 960],
      processor: ProcessorType.enum.fit,
      updateStore: false
    })
    // formats the server can't scale, e.g. SVG
    return !url && resource.mimeType?.startsWith('image/')
      ? getUrlForResource(space, resource, { disposition: 'inline' })
      : url
  }

  function getUrl(kind: FilePreviewKind, space: SpaceResource, resource: Resource) {
    if (kind === 'image') {
      return getImageUrl(space, resource)
    }
    if (kind !== 'pdf') {
      return getUrlForResource(space, resource)
    }
    if (Number(resource.size) > maxPdfSize) {
      return undefined
    }
    // always as PDF: as a document of the same origin anything else could run scripts
    return getUrlForResource(space, resource, {
      disposition: 'inline',
      mimeType: 'application/pdf'
    })
  }

  async function load(fileId: string) {
    // a public link only knows its own files, and those by their path
    hasFailed.value = !authStore.userContextReady
    if (unref(hasFailed)) {
      return
    }
    try {
      // what the server says, the note could claim anything
      const { space, path, ...context } = await getResourceContext(fileId)
      const resource = { ...context.resource, path }
      const kind = getFilePreviewKind(resource.mimeType)
      const url = await getUrl(kind, space, resource)
      if (isDisposed) {
        revokeUrl(url)
        return
      }
      preview.value = url ? { kind, url } : null
      hasFailed.value = !url
    } catch (error) {
      console.error(error)
      hasFailed.value = true
    }
  }

  onScopeDispose(() => {
    isDisposed = true
    revokeUrl(unref(preview)?.url)
  })

  return { preview, hasFailed, load }
}
