import { ref, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  useClientService,
  useMessages,
  useRenameResource,
  useResourcesStore
} from '@opencloud-eu/web-pkg'
import { getFileById } from '../helpers/fileById'
import { getPageName } from '../helpers/pages'
import { useAi } from './useAi'
import { useAiSettings } from './useAiSettings'
import { useMovePage } from './useMovePage'
import { getFolderPath, usePageFiles } from './usePageFiles'
import { usePageSuggestions } from './usePageSuggestions'

/**
 * Names the open page after its text, right away: the title can still be changed, or the change
 * undone.
 */
export function useSuggestTitle({
  space,
  page,
  save
}: {
  space: () => SpaceResource
  page: () => Resource
  /** saves pending changes, resolves to false if that failed */
  save: () => Promise<boolean>
}) {
  const { $gettext } = useGettext()
  const { webdav } = useClientService()
  const { showMessage } = useMessages()
  const resourcesStore = useResourcesStore()
  const { renameResource } = useRenameResource()
  const { getFreeName } = usePageFiles()
  const { showResult } = useMovePage()
  const { isConfigured } = useAi()
  const { openSettings, showAiError } = useAiSettings()
  const { canOrganize, readText, suggestTitle: askForTitle } = usePageSuggestions()

  const isSuggesting = ref(false)
  // whoever asks again wants another one
  const rejected: string[] = []

  // null if there is nothing to rename, the user knows why then
  async function findTitle() {
    if (!(await save())) {
      return null
    }
    const text = await readText(space(), page())
    if (!text) {
      showMessage({ title: $gettext('Write something first, the title comes from the text') })
      return null
    }
    const title = await askForTitle(space(), page(), text, { rejected })
    if (title === getPageName(page())) {
      showMessage({ title: $gettext('The title already fits') })
      return null
    }
    return title
  }

  async function rename(title: string) {
    const ownSpace = space()
    const { fileId, name: oldName, extension } = page()
    const name = await getFreeName(ownSpace, getFolderPath(page()), `${title}.${extension}`)
    // it tells itself if it fails
    await renameResource(ownSpace, page(), name)
    if (!resourcesStore.resources.some((other) => other.fileId === fileId && other.name === name)) {
      return
    }
    showResult(
      $gettext('The page is now called »%{name}«', { name: getPageName({ ...page(), name }) }),
      async () => {
        // it could be somewhere else meanwhile
        const current = await getFileById(webdav, ownSpace, fileId)
        // somebody could have done that already
        if (current.name !== oldName) {
          const freeName = await getFreeName(ownSpace, getFolderPath(current), oldName)
          await renameResource(ownSpace, current, freeName)
        }
      }
    )
  }

  async function suggestTitle() {
    if (!unref(isConfigured)) {
      openSettings()
      return
    }
    if (unref(isSuggesting)) {
      return
    }
    isSuggesting.value = true
    const { fileId } = page()
    try {
      const title = await findTitle()
      // the user can go to another page meanwhile
      if (title && page().fileId === fileId) {
        rejected.push(title)
        await rename(title)
      }
    } catch (error) {
      showAiError(error)
    } finally {
      isSuggesting.value = false
    }
  }

  return { canSuggest: () => canOrganize(page()), isSuggesting, suggestTitle }
}
