import { mock } from 'vitest-mock-extended'
import { ref, unref } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useMessages, useRenameResource, useResourcesStore } from '@opencloud-eu/web-pkg'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useAi } from '../../../src/composables/useAi'
import { useAiSettings } from '../../../src/composables/useAiSettings'
import { usePageSuggestions } from '../../../src/composables/usePageSuggestions'
import { useSuggestTitle } from '../../../src/composables/useSuggestTitle'

vi.mock('@opencloud-eu/web-pkg', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  useRenameResource: vi.fn()
}))
vi.mock('../../../src/composables/useAi')
vi.mock('../../../src/composables/useAiSettings')
vi.mock('../../../src/composables/usePageSuggestions')

const space = { id: 's' } as SpaceResource
const page = {
  id: 'p',
  fileId: 'p',
  name: 'Untitled.ocnote',
  extension: 'ocnote',
  path: '/a/Untitled.ocnote'
} as Resource

describe('useSuggestTitle', () => {
  it('renames the page right away and can undo that', async () => {
    const { suggestTitle, isSuggesting, renameResource, webdav } = setup()
    await suggestTitle()
    expect(renameResource).toHaveBeenCalledExactlyOnceWith(space, page, 'Atlas.ocnote')
    expect(unref(isSuggesting)).toBe(false)

    const moved = { ...page, name: 'Atlas.ocnote', path: '/b/Atlas.ocnote' } as Resource
    webdav.getFileInfo.mockResolvedValue(moved)
    await vi.mocked(useMessages().showMessage).mock.calls[0][0].actions[0].handler()
    expect(renameResource).toHaveBeenLastCalledWith(space, moved, page.name)
  })
  it('numbers a title that is taken', async () => {
    const { suggestTitle, renameResource } = setup({ siblings: ['Atlas.ocnote'] })
    await suggestTitle()
    expect(renameResource.mock.lastCall[2]).toBe('Atlas (1).ocnote')
  })
  it('finds another title when asked again', async () => {
    const { suggestTitle, suggestions } = setup()
    await suggestTitle()
    suggestions.suggestTitle.mockResolvedValue('Atlas Rollout')
    await suggestTitle()
    expect(suggestions.suggestTitle.mock.lastCall[3].rejected).toContain('Atlas')
  })
  it('opens the settings without a service', async () => {
    const { suggestTitle, settings, suggestions } = setup({ isConfigured: false })
    await suggestTitle()
    expect(settings.openSettings).toHaveBeenCalledTimes(1)
    expect(suggestions.readText).not.toHaveBeenCalled()
  })
  it.each([
    { name: 'the page is empty', options: { text: '' } },
    { name: 'the title fits already', options: { title: 'Untitled' } }
  ])('explains why nothing happens if $name', async ({ options }) => {
    const { suggestTitle, renameResource } = setup(options)
    await suggestTitle()
    expect(useMessages().showMessage).toHaveBeenCalledTimes(1)
    expect(renameResource).not.toHaveBeenCalled()
  })
  it('sends nothing if the text can not be saved', async () => {
    const { suggestTitle, suggestions } = setup({ isSaved: false })
    await suggestTitle()
    expect(suggestions.suggestTitle).not.toHaveBeenCalled()
  })
  it('tells if the service does not answer', async () => {
    const { suggestTitle, suggestions, settings, renameResource } = setup()
    suggestions.suggestTitle.mockRejectedValue(new Error('offline'))
    await suggestTitle()
    expect(settings.showAiError).toHaveBeenCalledTimes(1)
    expect(renameResource).not.toHaveBeenCalled()
  })
  it('promises nothing if renaming failed', async () => {
    const { suggestTitle, renameResource } = setup()
    renameResource.mockResolvedValue(undefined)
    await suggestTitle()
    expect(useMessages().showMessage).not.toHaveBeenCalled()
  })
  it('leaves the page alone that got opened meanwhile', async () => {
    const { suggestTitle, suggestions, renameResource, open } = setup()
    suggestions.suggestTitle.mockImplementation(() => {
      open({ ...page, id: 'x', fileId: 'x' } as Resource)
      return Promise.resolve('Atlas')
    })
    await suggestTitle()
    expect(renameResource).not.toHaveBeenCalled()
  })
})

function setup({
  text = 'About Atlas',
  title = 'Atlas',
  isSaved = true,
  isConfigured = true,
  siblings = []
}: {
  text?: string
  title?: string
  isSaved?: boolean
  isConfigured?: boolean
  siblings?: string[]
} = {}) {
  vi.mocked(useAi).mockReturnValue({
    isConfigured: ref(isConfigured)
  } as unknown as ReturnType<typeof useAi>)
  const settings = mock<ReturnType<typeof useAiSettings>>()
  vi.mocked(useAiSettings).mockReturnValue(settings)
  const suggestions = mock<ReturnType<typeof usePageSuggestions>>()
  suggestions.readText.mockResolvedValue(text)
  suggestions.suggestTitle.mockResolvedValue(title)
  vi.mocked(usePageSuggestions).mockReturnValue(suggestions)

  let current = page
  const renameResource = vi.fn((_space: SpaceResource, resource: Resource, name: string) => {
    useResourcesStore().resources = [{ ...resource, name }]
    return Promise.resolve()
  })
  vi.mocked(useRenameResource).mockReturnValue({ renameResource })
  const mocks = defaultComponentMocks()
  const webdav = vi.mocked(mocks.$clientService.webdav)
  webdav.listFiles.mockResolvedValue({
    resource: {} as Resource,
    children: siblings.map((name) => ({ name, extension: 'ocnote' }) as Resource)
  })
  let result: ReturnType<typeof useSuggestTitle>
  getComposableWrapper(
    () => {
      result = useSuggestTitle({
        space: () => space,
        page: () => current,
        save: () => Promise.resolve(isSaved)
      })
    },
    { mocks, provide: mocks }
  )
  const open = (next: Resource) => {
    current = next
  }
  return { ...result, open, renameResource, settings, suggestions, webdav }
}
