import { useGettext } from 'vue3-gettext'
import { HttpError, type Resource, type SpaceResource } from '@opencloud-eu/web-client'
import { useClientService, useUserStore } from '@opencloud-eu/web-pkg'
import { getFileById } from '../helpers/fileById'
import { addNewPage, getNewPages, isUntitled, removeNewPage } from '../helpers/newPages'
import { runUnlessOpen } from '../helpers/pageLock'
import { usePageFiles } from './usePageFiles'

/** Creates pages that need no decision first: neither a name nor a place. */
export function useNewPage() {
  const { $gettext } = useGettext()
  const { webdav } = useClientService()
  const userStore = useUserStore()
  const { createPage } = usePageFiles()

  // whoever comes twice without writing gets the same page again
  async function findEmptyPage(space: SpaceResource): Promise<Resource | null> {
    const last = getNewPages(userStore.user.id).findLast(
      ({ spaceId, needsPlace }) => spaceId === space.id && needsPlace
    )
    if (!last) {
      return null
    }
    try {
      const page = await getFileById(webdav, space, last.fileId)
      if (Number(page.size) || !isUntitled(page, [$gettext('Untitled')])) {
        return null
      }
      // somebody could be writing in another tab, that isn't stored yet
      return (await runUnlessOpen(last.fileId, () => Promise.resolve(page))) ?? null
    } catch (error) {
      if (error instanceof HttpError && error.statusCode === 404) {
        removeNewPage(userStore.user.id, last.fileId)
      }
      return null
    }
  }

  /** Throws if there is none in the end. */
  async function getNewPage(space: SpaceResource) {
    const emptyPage = await findEmptyPage(space)
    if (emptyPage) {
      return emptyPage
    }
    const page = await createPage(space, '/')
    addNewPage(userStore.user.id, { fileId: page.fileId, spaceId: space.id, needsPlace: true })
    return page
  }

  return { getNewPage }
}
