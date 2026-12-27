import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useClientService } from '@opencloud-eu/web-pkg'
import {
  createTitleMessages,
  getPlainText,
  type PageContext,
  parseTitle
} from '../helpers/organize'
import { getPageName, isIndexFile, isTextPageName } from '../helpers/pages'
import { getFolderPath } from './usePageFiles'
import { usePlaces } from './usePlaces'
import { useAi } from './useAi'

/** Asks the AI service of the user what to do with a stored page. Everything throws if it fails. */
export function usePageSuggestions() {
  const { webdav } = useClientService()
  const { canRead, chat } = useAi()
  const { getSpaceName } = usePlaces()

  /** The page of a folder has the name and the place of the folder. */
  function canOrganize(page: Resource) {
    return !page.isFolder && isTextPageName(page.name) && !isIndexFile(page) && canRead(page)
  }

  async function readText(space: SpaceResource, page: Resource) {
    const { body } = await webdav.getFileContents(space, { path: page.path })
    return getPlainText(page.name, body)
  }

  async function getContext(
    space: SpaceResource,
    page: Resource,
    text: string
  ): Promise<PageContext> {
    const folderPath = getFolderPath(page)
    const { children } = await webdav.listFiles(space, { path: folderPath })
    return {
      title: getPageName(page),
      folderLabel: `[${getSpaceName(space)}] ${folderPath}`,
      siblings: children
        .filter(
          (child) => child.id !== page.id && isTextPageName(child.name) && !isIndexFile(child)
        )
        .map(getPageName),
      text
    }
  }

  /** `rejected` are titles the user didn't like. */
  async function suggestTitle(
    space: SpaceResource,
    page: Resource,
    text: string,
    { rejected = [] }: { rejected?: string[] } = {}
  ) {
    const { system, user } = createTitleMessages(await getContext(space, page, text), {
      today: new Date().toLocaleDateString('sv'),
      rejected
    })
    return parseTitle(await chat(system, user))
  }

  return { canOrganize, readText, suggestTitle }
}
