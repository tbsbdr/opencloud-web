import { computed, ref, unref, watch } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import type { PageMeta } from './pageTree'
import { type MetaRef, usePagesFs } from './usePagesFs'

/** Icon and cover of a page, stored in the `.pages.json` of its parent folder. */
export function usePageMeta(space: SpaceResource, resource: Resource) {
  const fs = usePagesFs()
  const metaRef = ref<MetaRef | null>(null)
  const meta = ref<PageMeta>({})
  const coverUrl = ref('')

  fs.metaRefFor(space, resource).then(async (r) => {
    metaRef.value = r
    meta.value = await fs.readPageMeta(space, r)
  })

  // `file:<id>` covers are images in the assets folder, loaded with the user's credentials
  watch(
    () => unref(meta).cover,
    async (cover) => {
      coverUrl.value = cover?.startsWith('file:')
        ? await fs.coverUrl(space, cover.slice(5)).catch(() => '')
        : ''
    }
  )
  const coverStyle = computed(() => {
    const cover = unref(meta).cover
    if (cover?.startsWith('color:')) {
      return { background: cover.slice(6) }
    }
    return unref(coverUrl) ? { backgroundImage: `url(${unref(coverUrl)})` } : null
  })

  async function change(patch: PageMeta) {
    meta.value = { ...unref(meta), ...patch }
    await fs.setPageMeta(space, unref(metaRef)!, patch)
  }
  async function uploadCover(file: File) {
    await change({ cover: `file:${await fs.uploadCover(space, file)}` })
  }

  return { meta, coverStyle, change, uploadCover }
}
