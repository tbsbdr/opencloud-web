import {
  isPersonalSpaceResource,
  type Resource,
  type SpaceResource
} from '@opencloud-eu/web-client'
import { useClientService } from '@opencloud-eu/web-pkg'
import {
  createPlaceMessages,
  createTitleMessages,
  getPlainText,
  type PageContext,
  parsePlace,
  parseTitle,
  showsFiles
} from '../helpers/organize'
import type { Place } from '../helpers/places'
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

  async function readPage(space: SpaceResource, page: Resource) {
    const { body } = await webdav.getFileContents(space, { path: page.path })
    return { text: getPlainText(page.name, body), hasFiles: showsFiles(page.name, body) }
  }

  async function readText(space: SpaceResource, page: Resource) {
    return (await readPage(space, page)).text
  }

  function getFolderLabel(space: SpaceResource, page: Resource) {
    return `[${getSpaceName(space)}] ${getFolderPath(page)}`
  }

  async function getContext(
    space: SpaceResource,
    page: Resource,
    text: string
  ): Promise<PageContext> {
    const { children } = await webdav.listFiles(space, { path: getFolderPath(page) })
    return {
      title: getPageName(page),
      folderLabel: getFolderLabel(space, page),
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

  /** Resolves to null if the page should stay where it is. */
  async function suggestPlace(
    space: SpaceResource,
    page: Resource,
    text: string,
    places: Place[]
  ): Promise<Place | null> {
    // that is where pages lie that have no place yet, only people decide to leave them there
    const candidates = places.filter(
      (other) => !isPersonalSpaceResource(other.space) || other.folder.path !== '/'
    )
    if (!candidates.length) {
      return null
    }
    const title = getPageName(page)
    const isCurrent = (other: Place) =>
      other.space.id === space.id && other.folder.path === getFolderPath(page)
    const { system, user } = createPlaceMessages(
      { title, folderLabel: getFolderLabel(space, page), text },
      // its own title would be the best reason to leave it where it is
      candidates.map((other) =>
        isCurrent(other) ? { ...other, pages: other.pages.filter((name) => name !== title) } : other
      )
    )
    const place = parsePlace(await chat(system, user), candidates)
    return place && !isCurrent(place) ? place : null
  }

  return { canOrganize, readPage, readText, suggestTitle, suggestPlace }
}
