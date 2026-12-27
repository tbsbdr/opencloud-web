import { mock } from 'vitest-mock-extended'
import { ref, shallowRef, unref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import {
  LinkShare,
  ProjectSpaceResource,
  PublicSpaceResource,
  Resource,
  ShareTypes,
  SpaceResource
} from '@opencloud-eu/web-client'
import { useModals, useSharesStore } from '@opencloud-eu/web-pkg'
import type { NoteProperties } from '@opencloud-eu/web-pkg/editor'
import {
  defaultComponentMocks,
  getComposableWrapper,
  RouteLocation
} from '@opencloud-eu/web-test-helpers'
import { type OpenPage, useOpenPage } from '../../../src/composables/useOpenPage'
import { usePublishing } from '../../../src/composables/usePublishing'

const getResource = (name: string, options: Partial<Resource> = {}) =>
  ({
    id: name,
    fileId: name,
    name,
    path: `/wiki/${name}`,
    canShare: () => true,
    ...options
  }) as Resource
const page = getResource('page.md', { extension: 'md' })
const index = getResource('_index.ocnote', { extension: 'ocnote' })
const folder = getResource('wiki', { path: '/wiki', isFolder: true, canRename: () => true })
const space = mock<ProjectSpaceResource>({ id: 's', driveType: 'project', canShare: () => true })

const getLink = (resourceId: string, displayName = 'Pages website') =>
  ({
    id: 'link',
    resourceId,
    displayName,
    shareType: ShareTypes.link.value,
    webUrl: 'https://cloud.test/s/token'
  }) as LinkShare

describe('usePublishing', () => {
  describe('targets', () => {
    it('are the page, and the folder if it is the page of one', async () => {
      expect(unref((await setup({ file: page })).targets)).toEqual({ page })
      expect(unref((await setup({ file: index })).targets)).toEqual({ page: index, folder })
    })
    it.each([
      { name: 'nothing is open', options: { file: undefined } },
      { name: 'it is no text', options: { file: getResource('a.pdf') } },
      { name: 'it is in a vault', options: { file: { ...page, isInVault: true } as Resource } },
      { name: 'it can not be shared', options: { file: { ...page, canShare: () => false } } },
      { name: 'the user may not create links', options: { file: page, canCreateLinks: false } },
      {
        name: 'it is in a public link',
        options: { file: page, space: mock<PublicSpaceResource>({ driveType: 'public' }) }
      }
    ])('are empty if $name', async ({ options }) => {
      expect(unref((await setup(options as Parameters<typeof setup>[0])).targets)).toEqual({})
    })
    it('never include the root of a space, that would be everything in it', async () => {
      const root = { ...folder, path: '/' }
      expect(unref((await setup({ file: index, currentFolder: root })).targets)).toEqual({
        page: index
      })
    })
  })

  it('finds what is published already', async () => {
    const { scope, link, url } = await setup({ file: index, links: [getLink(index.id)] })
    expect(unref(scope)).toBe('page')
    expect(unref(link).id).toBe('link')
    expect(unref(url)).toBe(`${window.location.origin}/website`)
  })
  it('leaves other links alone', async () => {
    const { scope, link, url } = await setup({
      file: index,
      links: [getLink(folder.id, 'For Bob')]
    })
    expect(unref(scope)).toBe('folder')
    expect(unref(link)).toBeUndefined()
    expect(unref(url)).toBe('')
  })
  it('makes the look part of the address and remembers it', async () => {
    const { url, showNavigation, showUpdated, mocks, setProperty } = await setup({
      file: index,
      links: [getLink(folder.id)]
    })
    showNavigation.value = false
    await flushPromises()
    expect(unref(showNavigation)).toBe(false)
    expect(unref(showUpdated)).toBe(true)
    expect(setProperty).toHaveBeenCalledWith('website', { hideNavigation: true })
    unref(url)
    expect(mocks.$router.resolve).toHaveBeenLastCalledWith({
      name: 'pages-website',
      params: { token: 'token' },
      query: { title: 'wiki', nav: '0' }
    })
  })
  it('makes the look of a Markdown page part of the address', async () => {
    const { url, showUpdated, mocks, setProperty } = await setup({
      file: page,
      links: [getLink(page.id)]
    })
    showUpdated.value = false
    unref(url)
    expect(mocks.$router.resolve).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: { title: 'page', updated: '0' } })
    )
    expect(setProperty).not.toHaveBeenCalled()
  })
  it('knows whether visitors can find comments in the file', async () => {
    expect(unref((await setup({ file: index })).hasComments)).toBe(false)
    const properties = { 'comment:a': { text: 'a', at: '2026-01-01T00:00:00Z' } }
    expect(unref((await setup({ file: index, properties })).hasComments)).toBe(true)
  })
  it('names the page of a folder after the folder', async () => {
    const { url, mocks } = await setup({ file: index, links: [getLink(index.id)] })
    unref(url)
    expect(mocks.$router.resolve).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: { title: 'wiki' } })
    )
  })
  it('does not take a page for unpublished if its links are unknown', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { state, reload, mocks } = await setup({ file: page, failsToLoad: true })
    expect(unref(state)).toBe('failed')
    const { listPermissions } = mocks.$clientService.graphAuthenticated.permissions
    listPermissions.mockResolvedValue({ shares: [] } as any)
    await reload()
    expect(unref(state)).toBe('ready')
  })
  it('follows a change of the link in the panel with all links', async () => {
    const links = [getLink(page.id)]
    const { link } = await setup({ file: page, links })
    links[0] = { ...links[0], type: 'edit' } as LinkShare
    useSharesStore().linkShares = [links[0]]
    await flushPromises()
    expect(unref(link).type).toBe('edit')
  })
  it('publishes with a link that can only read', async () => {
    const { publish } = await setup({ file: page })
    await publish('secret')
    expect(useSharesStore().addLink).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: page,
        options: expect.objectContaining({ type: 'view', password: 'secret' })
      })
    )
  })
  it('asks before it removes the link', async () => {
    const link = getLink(page.id)
    const { unpublish } = await setup({ file: page, links: [link] })
    unpublish()
    expect(useSharesStore().deleteLink).not.toHaveBeenCalled()
    await vi.mocked(useModals().dispatchModal).mock.calls[0][0].onConfirm(undefined)
    expect(useSharesStore().deleteLink).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: page,
        linkShare: expect.objectContaining({ id: 'link' })
      })
    )
  })
})

async function setup({
  file,
  space: usedSpace = space,
  currentFolder = folder,
  links = [],
  canCreateLinks = true,
  failsToLoad = false,
  properties: initialProperties = {}
}: {
  file?: Resource
  space?: SpaceResource
  currentFolder?: Resource
  links?: LinkShare[]
  canCreateLinks?: boolean
  failsToLoad?: boolean
  /** those of the open note */
  properties?: NoteProperties
}) {
  const { openPage } = useOpenPage()
  const properties = shallowRef(initialProperties)
  const setProperty = vi.fn((name: string, value: unknown) => {
    properties.value = { ...unref(properties), [name]: value }
  })
  const hasProperties = file?.extension === 'ocnote'
  const editor = { properties, hasProperties, setProperty, readonly: ref(false) }
  openPage.value = {
    ...mock<OpenPage>(),
    file,
    app: { editor } as unknown as OpenPage['app']
  }
  const mocks = defaultComponentMocks()
  mocks.$router.resolve.mockReturnValue(
    mock<RouteLocation & { href: string }>({ href: '/website' })
  )
  mocks.$clientService.graphAuthenticated.permissions.listPermissions.mockImplementation(
    failsToLoad
      ? () => Promise.reject(new Error())
      : (_, id) => Promise.resolve({ shares: links.filter((l) => l.resourceId === id) } as any)
  )
  mocks.$clientService.webdav.getFileContents.mockResolvedValue({
    body: '{}',
    headers: { ETag: '1' }
  } as any)
  let publishing: ReturnType<typeof usePublishing>
  getComposableWrapper(
    () => {
      publishing = usePublishing(() => usedSpace)
    },
    {
      mocks,
      provide: mocks,
      pluginOptions: {
        abilities: canCreateLinks ? [{ action: 'create-all', subject: 'PublicLink' }] : [],
        piniaOptions: {
          capabilityState: { capabilities: { files_sharing: { api_enabled: true } } } as any,
          resourcesStore: { currentFolder }
        }
      }
    }
  )
  await flushPromises()
  return { ...publishing, mocks, setProperty }
}
