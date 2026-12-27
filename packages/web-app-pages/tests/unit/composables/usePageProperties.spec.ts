import { mock } from 'vitest-mock-extended'
import { HttpError, Resource, SpaceResource } from '@opencloud-eu/web-client'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { usePageProperties } from '../../../src/composables/usePageProperties'

const note = { fileId: 'n', name: 'a.ocnote', path: '/a.ocnote', etag: '1' } as Resource
const folder = { fileId: 'f', name: 'b', path: '/b', etag: '1', isFolder: true } as Resource
let spaceCount = 0

describe('usePageProperties', () => {
  it('reads the icon of a note', async () => {
    const { getProperties, loadProperties, space } = setup({ '/a.ocnote': '🚀' })
    expect(getProperties(space, note)).toEqual({})
    await loadProperties(space, note)
    expect(getProperties(space, note)).toEqual({ icon: '🚀' })
  })
  it('shows a folder like its page', async () => {
    const { getProperties, loadProperties, space } = setup({ '/b/_index.ocnote': '🌍' })
    await loadProperties(space, folder)
    expect(getProperties(space, folder).icon).toBe('🌍')
  })
  it('accepts a folder without a page', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { getProperties, loadProperties, space } = setup()
    await loadProperties(space, folder)
    expect(getProperties(space, folder)).toEqual({})
    expect(error).not.toHaveBeenCalled()
  })
  it('reads a file again only after it changed', async () => {
    const { getProperties, loadProperties, space, icons, webdav } = setup({ '/a.ocnote': '🚀' })
    await Promise.all([loadProperties(space, note), loadProperties(space, note)])
    expect(webdav.getFileContents).toHaveBeenCalledTimes(1)
    icons['/a.ocnote'] = '🌍'
    await loadProperties(space, { ...note, etag: '2' })
    expect(getProperties(space, note).icon).toBe('🌍')
  })
  it('does not read other formats and encrypted files', async () => {
    const { loadProperties, space, webdav } = setup()
    await loadProperties(space, { ...note, name: 'a.pdf' })
    await loadProperties(space, { ...note, isInVault: true } as Resource)
    expect(webdav.getFileContents).not.toHaveBeenCalled()
  })
  it('prefers what the open page says over a running request', async () => {
    const { getProperties, setProperties, loadProperties, space } = setup({ '/a.ocnote': '🚀' })
    const load = loadProperties(space, note)
    setProperties(space, note, { icon: '🌍' })
    await load
    expect(getProperties(space, note).icon).toBe('🌍')
  })
  it('shows a broken note without an icon', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { getProperties, loadProperties, space, webdav } = setup()
    vi.mocked(webdav.getFileContents).mockResolvedValue({ body: '{"type":' })
    await loadProperties(space, note)
    expect(getProperties(space, note)).toEqual({})
    expect(error).toHaveBeenCalledTimes(1)
  })
})

function setup(icons: Record<string, string> = {}) {
  // what is known is shared, so every test has its own space
  const space = mock<SpaceResource>({ id: `space-${spaceCount++}` })
  const mocks = defaultComponentMocks()
  const { webdav } = mocks.$clientService
  vi.mocked(webdav.getFileContents).mockImplementation((_space, { path }) =>
    icons[path]
      ? Promise.resolve({ body: JSON.stringify({ properties: { icon: icons[path] } }) })
      : Promise.reject(new HttpError('', mock<Response>(), 404))
  )
  let result: ReturnType<typeof usePageProperties>
  getComposableWrapper(
    () => {
      result = usePageProperties()
    },
    { mocks, provide: mocks }
  )
  return { ...result, space, icons, webdav }
}
