import { flushPromises } from '@vue/test-utils'
import { mock } from 'vitest-mock-extended'
import { nextTick, ref } from 'vue'
import { HttpError, type Resource, type SpaceResource } from '@opencloud-eu/web-client'
import { useMessages, useSpacesStore } from '@opencloud-eu/web-pkg'
import {
  defaultComponentMocks,
  getComposableWrapper,
  type RouteLocation
} from '@opencloud-eu/web-test-helpers'
import { useAi } from '../../../src/composables/useAi'
import { useAutoOrganize } from '../../../src/composables/useAutoOrganize'
import { useMovePage } from '../../../src/composables/useMovePage'
import { usePageSuggestions } from '../../../src/composables/usePageSuggestions'
import { usePlaces } from '../../../src/composables/usePlaces'
import { addNewPage, getNewPages, type NewPage } from '../../../src/helpers/newPages'
import type { Place } from '../../../src/helpers/places'

vi.mock('../../../src/composables/useAi')
vi.mock('../../../src/composables/useMovePage')
vi.mock('../../../src/composables/usePageSuggestions')
vi.mock('../../../src/composables/usePlaces')

const space = { id: 's', driveType: 'personal', isOwner: () => true } as unknown as SpaceResource
const team = { id: 't', driveType: 'project' } as SpaceResource
const places = [space, team].map((target): Place => ({
  space: target,
  spaceName: target.id,
  folder: { path: '/a' } as Resource,
  pages: [],
  isShared: target === team
}))
const newPage: NewPage = { fileId: 'p', spaceId: 's', needsPlace: true }
const text = 'A text that is long enough to find a title for it'
const day = 24 * 60 * 60 * 1000

// what is left from the last time is only looked at once by account
let userId = 0

describe('useAutoOrganize', () => {
  beforeEach(() => {
    localStorage.clear()
    userId++
  })

  it('names and sorts a new page once it is left', async () => {
    const { leave, movePageTo, page, getOpenPages } = setup()
    expect(movePageTo).not.toHaveBeenCalled()
    await leave()
    expect(movePageTo).toHaveBeenCalledExactlyOnceWith(space, page, places[0], 'Atlas.ocnote')
    expect(getOpenPages()).toEqual([])
  })
  it('waits for the text when the view goes away', async () => {
    const { result, wrapper, movePageTo, pageId } = setup()
    // the route changes before the view goes away
    pageId.value = undefined
    wrapper.unmount()
    result.leavePage(Promise.resolve(false))
    await flushPromises()
    expect(movePageTo).not.toHaveBeenCalled()
    result.leavePage(Promise.resolve(true))
    await flushPromises()
    expect(movePageTo).toHaveBeenCalledTimes(1)
  })
  it.each([
    { name: 'the user did not switch it on', options: { autoOrganize: false } },
    { name: 'the page is not new', options: { newPages: [] } },
    { name: 'there is hardly any text', options: { text: 'Hi' } },
    { name: 'the page is open again', options: { query: { pageId: 'p' } } },
    { name: 'another app shows the page', options: { query: { fileId: 'p' } } }
  ])('changes nothing if $name', async ({ options }) => {
    const { leave, movePageTo } = setup(options)
    await leave()
    expect(movePageTo).not.toHaveBeenCalled()
  })
  it.each([
    { name: 'is gone', options: { isGone: true } },
    { name: 'has a name and a place', options: { path: '/a/Plan.ocnote' } },
    { name: 'can not be moved', options: { canMove: false } }
  ])('forgets a page that $name', async ({ options }) => {
    const { leave, movePageTo, getOpenPages } = setup(options)
    await leave()
    expect(movePageTo).not.toHaveBeenCalled()
    expect(getOpenPages()).toEqual([])
  })
  it('leaves a page where the user put it', async () => {
    const newPages = [{ ...newPage, needsPlace: false }]
    const { leave, movePageTo, page, suggestions } = setup({ newPages })
    await leave()
    expect(suggestions.suggestPlace).not.toHaveBeenCalled()
    expect(movePageTo).toHaveBeenCalledWith(space, page, null, 'Atlas.ocnote')
  })
  it('keeps the name somebody gave it', async () => {
    const { leave, movePageTo, page, suggestions } = setup({ path: '/Plan.ocnote' })
    await leave()
    expect(suggestions.suggestTitle).not.toHaveBeenCalled()
    expect(movePageTo).toHaveBeenCalledWith(space, page, places[0], 'Plan.ocnote')
  })
  it('does not separate a page from the files it shows', async () => {
    const { leave, suggestions } = setup({ hasFiles: true })
    await leave()
    expect(suggestions.suggestPlace.mock.calls[0][3]).toEqual([places[0]])
  })
  it('asks before others can see a page', async () => {
    const { leave, movePageTo, page, suggestions } = setup()
    suggestions.suggestPlace.mockResolvedValue(places[1])
    await leave()
    expect(movePageTo).toHaveBeenCalledExactlyOnceWith(space, page, null, 'Atlas.ocnote')
    const { actions } = vi.mocked(useMessages().showMessage).mock.calls[0][0]
    await actions[0].handler()
    expect(movePageTo).toHaveBeenLastCalledWith(space, page, places[1])
  })
  it('leaves a page alone that is open in another tab', async () => {
    const request = vi.fn((_name, _options, run) => run(null))
    vi.stubGlobal('navigator', { ...navigator, locks: { request } })
    const { leave, suggestions, getOpenPages } = setup()
    await leave()
    vi.unstubAllGlobals()
    expect(suggestions.readPage).not.toHaveBeenCalled()
    expect(getOpenPages()).toEqual([newPage])
  })
  it('leaves a page alone that another tab opens before the answer is there', async () => {
    const request = vi.fn((_name, _options, run) => run({}))
    const query = vi.fn().mockResolvedValue({ pending: [{ name: 'oc-pages-open:p' }] })
    vi.stubGlobal('navigator', { ...navigator, locks: { request, query } })
    const { leave, movePageTo, suggestions, getOpenPages } = setup()
    await leave()
    vi.unstubAllGlobals()
    expect(suggestions.readPage).toHaveBeenCalledTimes(1)
    expect(movePageTo).not.toHaveBeenCalled()
    expect(getOpenPages()).toEqual([newPage])
  })
  it('leaves a page alone that changed before the answer is there', async () => {
    const { leave, movePageTo, page, webdav } = setup()
    await flushPromises()
    webdav.getFileInfo.mockResolvedValueOnce(page).mockResolvedValue({ ...page, etag: 'new' })
    await leave()
    expect(movePageTo).not.toHaveBeenCalled()
  })
  it('stops once it is switched off', async () => {
    const { leave, movePageTo, settings, suggestions } = setup()
    suggestions.suggestTitle.mockImplementation(() => {
      settings.value.autoOrganize = false
      return Promise.resolve('Atlas')
    })
    await leave()
    expect(movePageTo).not.toHaveBeenCalled()
  })
  it('goes on catching up after a page that can not be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const newPages = [newPage, { ...newPage, fileId: 'q' }]
    const { suggestions } = setup({ openId: '', age: day, newPages, isFirstForbidden: true })
    await flushPromises()
    expect(suggestions.readPage).toHaveBeenCalledTimes(1)
  })
  it('does not forget a page only because the server did not answer', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { leave, webdav, getOpenPages } = setup()
    webdav.getFileInfo.mockRejectedValue(new HttpError('', undefined, 503))
    await leave()
    expect(getOpenPages()).toEqual([newPage])
  })
  it('stops catching up at the first failure, without a message', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const newPages = [newPage, { ...newPage, fileId: 'q' }]
    const { suggestions } = setup({ openId: '', age: day, newPages, isOffline: true })
    await flushPromises()
    expect(suggestions.readPage).toHaveBeenCalledTimes(1)
    expect(useMessages().showErrorMessage).not.toHaveBeenCalled()
  })
  it('tells if it failed and tries again the next time', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { leave, suggestions, getOpenPages } = setup()
    suggestions.suggestTitle.mockRejectedValue(new Error('offline'))
    await leave()
    expect(useMessages().showErrorMessage).toHaveBeenCalledTimes(1)
    expect(getOpenPages()).toEqual([newPage])
  })
  it.each([
    { name: 'from yesterday', age: day, expected: 1 },
    { name: 'somebody just changed', age: 0, expected: 0 }
  ])('catches up on a page $name: $expected', async ({ age, expected }) => {
    const { movePageTo } = setup({ openId: '', age })
    await flushPromises()
    expect(movePageTo).toHaveBeenCalledTimes(expected)
  })
})

function setup({
  autoOrganize = true,
  canMove = true,
  newPages = [newPage],
  path = '/Untitled (1).ocnote',
  hasFiles = false,
  isGone = false,
  query = {},
  isOffline = false,
  isFirstForbidden = false,
  openId = 'p',
  age = 0,
  ...content
}: {
  autoOrganize?: boolean
  canMove?: boolean
  newPages?: NewPage[]
  path?: string
  text?: string
  hasFiles?: boolean
  isGone?: boolean
  query?: Record<string, string>
  isOffline?: boolean
  isFirstForbidden?: boolean
  openId?: string
  age?: number
} = {}) {
  const user = `${userId}`
  newPages.forEach((page) => addNewPage(user, page))
  const page = {
    id: 'p',
    fileId: 'p',
    name: path.split('/').pop(),
    extension: 'ocnote',
    path,
    mdate: new Date(Date.now() - age).toUTCString()
  } as Resource

  const movePageTo = vi.fn().mockResolvedValue(page)
  vi.mocked(useMovePage).mockReturnValue(
    mock<ReturnType<typeof useMovePage>>({ canMove: () => canMove, movePageTo })
  )
  vi.mocked(usePlaces).mockReturnValue(
    mock<ReturnType<typeof usePlaces>>({
      listPlaces: () => Promise.resolve({ places, isComplete: true })
    })
  )
  const settings = ref({ url: 'x', model: 'x', key: '', autoOrganize })
  vi.mocked(useAi).mockReturnValue({
    isConfigured: ref(true),
    settings
  } as unknown as ReturnType<typeof useAi>)
  const suggestions = mock<ReturnType<typeof usePageSuggestions>>()
  suggestions.canOrganize.mockReturnValue(true)
  suggestions.readPage.mockResolvedValue({ text, hasFiles, ...content })
  suggestions.suggestPlace.mockResolvedValue(places[0])
  if (isOffline) {
    suggestions.suggestTitle.mockRejectedValue(new Error('offline'))
  } else {
    suggestions.suggestTitle.mockResolvedValue('Atlas')
  }
  vi.mocked(usePageSuggestions).mockReturnValue(suggestions)

  const mocks = defaultComponentMocks({
    currentRoute: { name: 'x', query } as unknown as RouteLocation
  })
  const webdav = vi.mocked(mocks.$clientService.webdav)
  if (isGone) {
    webdav.getFileInfo.mockRejectedValue(new HttpError('', undefined, 404))
  } else {
    webdav.getFileInfo.mockResolvedValue(page)
  }

  if (isFirstForbidden) {
    webdav.getFileInfo.mockRejectedValueOnce(new HttpError('', undefined, 403))
  }

  const pageId = ref<string | undefined>(openId)
  let result: ReturnType<typeof useAutoOrganize>
  const wrapper = getComposableWrapper(
    () => {
      vi.mocked(useSpacesStore().getSpace).mockReturnValue(space)
      result = useAutoOrganize(pageId)
    },
    {
      mocks,
      provide: mocks,
      pluginOptions: { piniaOptions: { userState: { user: { id: user } as any } } }
    }
  )
  async function leave() {
    pageId.value = 'other'
    await nextTick()
    await flushPromises()
  }
  return {
    settings,
    webdav,
    wrapper,
    pageId,
    result,
    leave,
    movePageTo,
    page,
    suggestions,
    getOpenPages: () => getNewPages(user)
  }
}
