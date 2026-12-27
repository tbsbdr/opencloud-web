import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import type { GetFileContentsResponse } from '@opencloud-eu/web-client/webdav'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useAi } from '../../../src/composables/useAi'
import { usePageSuggestions } from '../../../src/composables/usePageSuggestions'

vi.mock('../../../src/composables/useAi')

const space = { id: 't', driveType: 'project', name: 'Team' } as SpaceResource
const getPage = (name: string, options: Partial<Resource> = {}) =>
  ({ id: name, name, extension: name.split('.').pop(), path: `/a/${name}`, ...options }) as Resource

describe('usePageSuggestions', () => {
  it.each([
    { name: 'a note', page: getPage('a.ocnote'), expected: true },
    { name: 'a PDF', page: getPage('a.pdf'), expected: false },
    { name: 'the page of a folder', page: getPage('_index.ocnote'), expected: false },
    { name: 'a page in a vault', page: getPage('a.ocnote', { isInVault: true }), expected: false }
  ])('can organize $name: $expected', ({ page, expected }) => {
    expect(setup().canOrganize(page)).toBe(expected)
  })
  it('asks for a title with the pages around it', async () => {
    const { suggestTitle, readText, chat, webdav } = setup()
    webdav.getFileContents.mockResolvedValue({ body: ' Text ' } as GetFileContentsResponse)
    const page = getPage('Untitled.md')
    const text = await readText(space, page)
    chat.mockResolvedValue('{"title": "Atlas"}')
    expect(await suggestTitle(space, page, text)).toBe('Atlas')
    const [system, user] = chat.mock.calls[0]
    expect(system).toContain('Current folder: [Team] /a')
    expect(system).toContain('Other pages in it: Plan\n')
    expect(user).toBe('Text')
  })
})

function setup() {
  const chat = vi.fn<ReturnType<typeof useAi>['chat']>()
  vi.mocked(useAi).mockReturnValue({
    chat,
    canRead: ({ isInVault }: Resource) => !isInVault
  } as unknown as ReturnType<typeof useAi>)
  const mocks = defaultComponentMocks()
  const webdav = vi.mocked(mocks.$clientService.webdav)
  webdav.listFiles.mockResolvedValue({
    resource: getPage('a'),
    children: ['Untitled.md', 'Plan.ocnote', '_index.ocnote', 'photo.png'].map((name) =>
      getPage(name)
    )
  })
  let result: ReturnType<typeof usePageSuggestions>
  getComposableWrapper(
    () => {
      result = usePageSuggestions()
    },
    { mocks, provide: mocks }
  )
  return { ...result, chat, webdav }
}
