import { mock } from 'vitest-mock-extended'
import { nextTick, ref, unref } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useEmbedMode, useViewMode } from '@opencloud-eu/web-pkg'
import {
  defaultComponentMocks,
  getComposableWrapper,
  RouteLocation
} from '@opencloud-eu/web-test-helpers'
import { pagesViewMode } from '../../../src/helpers/pages'
import { useOpenPageAction } from '../../../src/composables/useOpenPageAction'
import { usePagesMode } from '../../../src/composables/usePagesMode'
import { usePagesRoute } from '../../../src/composables/usePagesRoute'

vi.mock('@opencloud-eu/web-pkg', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  useViewMode: vi.fn(),
  useEmbedMode: vi.fn()
}))

const space = mock<SpaceResource>({ driveType: 'project' })
const publicSpace = mock<SpaceResource>({ driveType: 'public' })
const note = {
  id: 'note',
  name: 'note.md',
  path: '/note.md',
  isFolder: false
} as Resource

describe('usePagesMode', () => {
  it('shows pages to signed in users', () => {
    const { mode } = setup()
    expect(unref(mode.isPagesMode)).toBe(true)
    expect(mode.canShowPages(space)).toBe(true)
  })
  it.each([
    { name: 'a visitor of a public link', options: { isSignedIn: false } },
    { name: 'a guest', options: { isSignedIn: false, isGuest: true } },
    { name: 'an app that embeds the files', options: { isEmbedded: true } }
  ])('is off for $name, also if the view got picked before', ({ options }) => {
    const { mode } = setup(options)
    expect(unref(mode.isPagesMode)).toBe(false)
    expect(mode.canShowPages(space)).toBe(false)
  })
  it('is off for public links of a signed in user', () => {
    expect(setup().mode.canShowPages(publicSpace)).toBe(false)
  })
})

describe('useOpenPageAction', () => {
  function isVisible(resource: Partial<Resource>, options = {}, target = space) {
    const { action } = setup(options)
    const resources = [{ ...note, ...resource }] as Resource[]
    return action.isVisible({ space: target, resources })
  }

  it('opens documents', () => {
    expect(isVisible({})).toBe(true)
  })
  it('leaves files alone that are no documents', () => {
    expect(isVisible({ name: 'photo.jpg', path: '/photo.jpg' })).toBe(false)
  })
  it('leaves the documents of users of other views alone', () => {
    expect(isVisible({}, { viewMode: 'resource-table' })).toBe(false)
  })
  it('leaves a shared single file alone, it has no folder', () => {
    expect(isVisible({ path: '/' })).toBe(false)
  })
  it('leaves files of public links alone', () => {
    expect(isVisible({}, {}, publicSpace)).toBe(false)
  })
})

describe('usePagesRoute', () => {
  it('shows the page of a link, no matter which view the user prefers', () => {
    const { viewMode } = setup({ viewMode: 'resource-table', query: { pageId: 'note' } })
    expect(unref(viewMode)).toBe(pagesViewMode)
  })
  it('keeps the preferred view without a page', () => {
    const { viewMode } = setup({ viewMode: 'resource-table' })
    expect(unref(viewMode)).toBe('resource-table')
  })
  it('keeps the view of a public link', () => {
    const { viewMode } = setup({
      viewMode: 'resource-table',
      query: { pageId: 'note' },
      isSignedIn: false
    })
    expect(unref(viewMode)).toBe('resource-table')
  })
  it('takes the page out of the route when the user switches to another view', async () => {
    const { viewMode, mocks } = setup({ query: { pageId: 'note', fileId: 'folder' } })
    viewMode.value = 'resource-table'
    await nextTick()
    expect(mocks.$router.replace).toHaveBeenCalledWith({ query: { fileId: 'folder' } })
  })
})

function setup({
  viewMode: initialViewMode = pagesViewMode as string,
  query = {} as Record<string, string>,
  isSignedIn = true,
  isGuest = false,
  isEmbedded = false
} = {}) {
  const viewMode = ref(initialViewMode)
  vi.mocked(useViewMode).mockReturnValue(viewMode)
  vi.mocked(useEmbedMode).mockReturnValue(
    mock<ReturnType<typeof useEmbedMode>>({ isEnabled: ref(isEmbedded) as any })
  )
  const mocks = defaultComponentMocks({ currentRoute: { path: '/', query } as RouteLocation })
  let result: {
    mode: ReturnType<typeof usePagesMode>
    action: ReturnType<typeof useOpenPageAction>['action']
  }
  getComposableWrapper(
    () => {
      usePagesRoute()
      result = { mode: usePagesMode(), action: useOpenPageAction().action }
    },
    {
      mocks,
      provide: mocks,
      pluginOptions: {
        piniaOptions: {
          authState: { userContextReady: isSignedIn, guestContextReady: isGuest } as any
        }
      }
    }
  )
  return { ...result, viewMode, mocks }
}
