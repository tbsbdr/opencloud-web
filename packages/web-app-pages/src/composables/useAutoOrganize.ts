import { onMounted, type Ref, unref, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import {
  HttpError,
  isPersonalSpaceResource,
  type SpaceResource,
  type Resource
} from '@opencloud-eu/web-client'
import {
  type Action,
  queryItemAsString,
  useClientService,
  useMessages,
  useRouter,
  useSpacesStore,
  useUserStore
} from '@opencloud-eu/web-pkg'
import { getFileById } from '../helpers/fileById'
import { getNewPages, isUntitled, type NewPage, removeNewPage } from '../helpers/newPages'
import { isOpening, runUnlessOpen } from '../helpers/pageLock'
import { getPageName, isPageInRoute } from '../helpers/pages'
import { getPlaceLabel, type Place } from '../helpers/places'
import { useAi } from './useAi'
import { useMovePage } from './useMovePage'
import { getFolderPath } from './usePageFiles'
import { usePageSuggestions } from './usePageSuggestions'
import { usePlaces } from './usePlaces'

// a title can't be made up from a few words
const minTextLength = 30
// a page nobody left properly, e.g. by closing the tab, might still be open somewhere else
const minIdleTime = 60 * 60 * 1000

// in seconds, enough to read it and to think about it
const offerTimeout = 30

// one page after the other, two could get the same name otherwise
let queue = Promise.resolve()
// once by account until the browser loads everything again
const caughtUpUserIds = new Set<string>()

/**
 * Names and sorts the pages the user created, if they switched that on. It happens once a page is
 * left, so nothing changes under the hands of somebody who is writing. It never moves a page to where
 * others can see it, that takes a click.
 */
export function useAutoOrganize(pageId: Readonly<Ref<string | undefined>>) {
  const { $gettext } = useGettext()
  const { webdav } = useClientService()
  const router = useRouter()
  const spacesStore = useSpacesStore()
  const userStore = useUserStore()
  const { removeMessage, showErrorMessage, showMessage } = useMessages()
  const { settings, isConfigured } = useAi()
  const { canMove, movePageTo } = useMovePage()
  const { listPlaces } = usePlaces()
  const { canOrganize, readPage, suggestPlace, suggestTitle } = usePageSuggestions()

  const userId = userStore.user?.id
  const isActive = () => !!userId && unref(isConfigured) && unref(settings).autoOrganize

  async function findPlace(
    space: SpaceResource,
    page: Resource,
    { text, hasFiles }: { text: string; hasFiles: boolean }
  ) {
    const { places } = await listPlaces(space)
    // files next to it would stay behind
    const candidates = hasFiles ? places.filter((place) => place.space.id === space.id) : places
    return suggestPlace(space, page, text, candidates)
  }

  async function organize({ fileId, spaceId, needsPlace }: NewPage, minIdle: number) {
    const space = spacesStore.getSpace(spaceId)
    if (!space) {
      return
    }
    const page = await getFileById(webdav, space, fileId).catch((error): null => {
      if (error instanceof HttpError && error.statusCode === 404) {
        return null
      }
      throw error
    })
    if (!page) {
      // deleted meanwhile
      removeNewPage(userId, fileId)
      return
    }
    const isNameless = isUntitled(page, ['Untitled', $gettext('Untitled')])
    // somebody could have given it a place already
    const isPlaceless = needsPlace && isPersonalSpaceResource(space) && getFolderPath(page) === '/'
    if (!canOrganize(page) || !canMove(page) || (!isNameless && !isPlaceless)) {
      removeNewPage(userId, fileId)
      return
    }
    if (Date.now() - new Date(page.mdate).getTime() < minIdle) {
      return
    }
    // in another tab it could have text that isn't stored yet
    await runUnlessOpen(fileId, () => improve(space, page, { isNameless, isPlaceless }))
  }

  // opened again here or in another tab, by any app here, or changed
  async function isInUse(space: SpaceResource, page: Resource) {
    const route = unref(router.currentRoute)
    if (isPageInRoute(route, page) || queryItemAsString(route.query.fileId) === page.fileId) {
      return true
    }
    const [isAwaited, { etag }] = await Promise.all([
      isOpening(page.fileId),
      getFileById(webdav, space, page.fileId)
    ])
    return isAwaited || etag !== page.etag
  }

  async function improve(
    space: SpaceResource,
    page: Resource,
    { isNameless, isPlaceless }: { isNameless: boolean; isPlaceless: boolean }
  ) {
    const content = await readPage(space, page)
    if (content.text.length < minTextLength) {
      return
    }
    const [place, title] = await Promise.all([
      isPlaceless ? findPlace(space, page, content) : null,
      isNameless ? suggestTitle(space, page, content.text) : null
    ])
    // the answer took a while, the next time the page is left will do
    if (!isActive() || (await isInUse(space, page))) {
      return
    }
    const privatePlace = place?.isShared ? null : place
    if (privatePlace || title) {
      const name = title ? `${title}.${page.extension}` : page.name
      page = (await movePageTo(space, page, privatePlace, name)) ?? page
    }
    if (place?.isShared) {
      offerPlace(space, page, place)
    }
    removeNewPage(userId, page.fileId)
  }

  function offerPlace(space: SpaceResource, { fileId, ...page }: Resource, place: Place) {
    const action: Action = {
      name: 'move-page',
      icon: 'folder-transfer',
      label: () => $gettext('Move'),
      isVisible: () => true,
      handler: async () => {
        removeMessage(message)
        try {
          // it could have got another name meanwhile
          await movePageTo(space, await getFileById(webdav, space, fileId), place)
        } catch (error) {
          console.error(error)
          showErrorMessage({ title: $gettext('Page could not be moved'), errors: [error] })
        }
      }
    }
    const message = showMessage({
      title: $gettext('»%{name}« fits into »%{folder}«, others can see it there', {
        name: getPageName(page as Resource),
        folder: getPlaceLabel(place)
      }),
      timeout: offerTimeout,
      actions: [action]
    })
  }

  // it could be done meanwhile
  async function organizeIfNew(fileId: string, minIdle = 0) {
    const newPage = getNewPages(userId).find((page) => page.fileId === fileId)
    // it could be switched off meanwhile, too
    if (newPage && isActive()) {
      await organize(newPage, minIdle)
    }
  }

  function enqueue(fileId: string, saved = Promise.resolve(true)) {
    queue = queue.then(async () => {
      try {
        if (await saved) {
          await organizeIfNew(fileId)
        }
      } catch (error) {
        console.error(error)
        // it stays as it is, and gets another chance the next time
        showErrorMessage({
          title: $gettext('The new page could not be named and sorted automatically'),
          errors: [error]
        })
      }
    })
  }

  // nobody waits for these, so nobody needs to know if it fails
  async function catchUp(fileIds: string[]) {
    for (const fileId of fileIds) {
      try {
        await organizeIfNew(fileId, minIdleTime)
      } catch (error) {
        console.error(error)
        // the others won't work either, unless it is about this page
        if (!(error instanceof HttpError) || !(error.statusCode < 500)) {
          return
        }
      }
    }
  }

  // the route already leads somewhere else when the view goes away
  let openId = unref(pageId)
  /** For when the view goes away, `saved` resolves once the text is stored. */
  function leavePage(saved: Promise<boolean>) {
    if (isActive() && openId) {
      enqueue(openId, saved)
    }
  }
  watch(pageId, (newId, leftId) => {
    openId = newId
    if (isActive() && leftId) {
      enqueue(leftId)
    }
  })

  // what is left from the last time
  onMounted(() => {
    if (!isActive() || caughtUpUserIds.has(userId)) {
      return
    }
    caughtUpUserIds.add(userId)
    const fileIds = getNewPages(userId).map(({ fileId }) => fileId)
    queue = queue.then(() => catchUp(fileIds.filter((fileId) => fileId !== unref(pageId))))
  })

  return { leavePage }
}
