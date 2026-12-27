import { unref } from 'vue'
import { mock } from 'vitest-mock-extended'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useGetResourceContext } from '../../../../src/composables/resources/useGetResourceContext'
import { useLoadPreview } from '../../../../src/composables/resources/useLoadPreview'
import { useFilePreview } from '../../../../src/editor/composables/useFilePreview'

vi.mock('../../../../src/composables/resources/useGetResourceContext', () => ({
  useGetResourceContext: vi.fn()
}))
vi.mock('../../../../src/composables/resources/useLoadPreview', () => ({
  useLoadPreview: vi.fn()
}))

describe('useFilePreview', () => {
  it('streams videos', async () => {
    const { result, webdav } = getWrapper({ mimeType: 'video/mp4' })
    await result.load('a$b!c')
    expect(unref(result.preview)).toEqual({ kind: 'video', url: 'https://cloud.example/file' })
    expect(webdav.getFileUrl.mock.calls[0][2].disposition).toBeUndefined()
  })
  it('loads a PDF as nothing else than a PDF', async () => {
    const { result, webdav } = getWrapper({ mimeType: 'application/pdf' })
    await result.load('a$b!c')
    expect(webdav.getFileUrl.mock.calls[0][2]).toMatchObject({
      disposition: 'inline',
      mimeType: 'application/pdf'
    })
  })
  it('does not load a huge PDF', async () => {
    const { result, webdav } = getWrapper({ mimeType: 'application/pdf', size: 200 * 1024 ** 2 })
    await result.load('a$b!c')
    expect(webdav.getFileUrl).not.toHaveBeenCalled()
    expect(unref(result.hasFailed)).toBe(true)
  })
  it('never shows a web page', async () => {
    const { result, webdav } = getWrapper({ name: 'x.pdf', mimeType: 'text/html' })
    await result.load('a$b!c')
    expect(webdav.getFileUrl).not.toHaveBeenCalled()
    expect(unref(result.preview)).toBeNull()
  })
  it('takes images in the size of the note, the original if the server has none', async () => {
    const { result, webdav, loadPreview } = getWrapper({ mimeType: 'image/svg+xml' })
    loadPreview.mockResolvedValueOnce('blob:small')
    await result.load('a$b!c')
    expect(unref(result.preview).url).toBe('blob:small')
    expect(webdav.getFileUrl).not.toHaveBeenCalled()

    await result.load('a$b!c')
    expect(unref(result.preview).url).toBe('https://cloud.example/file')
  })
  it('tells when the file is gone', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { result, getResourceContext } = getWrapper({})
    getResourceContext.mockRejectedValue(new Error('404'))
    await result.load('a$b!c')
    expect(unref(result.hasFailed)).toBe(true)
  })
  it('asks for the path the file has now', async () => {
    const { result, webdav } = getWrapper({ mimeType: 'video/mp4', path: '/' })
    await result.load('a$b!c')
    expect(webdav.getFileUrl.mock.calls[0][1].path).toBe('/films/tour')
  })
  it('does not try it in a public link', async () => {
    const { result, getResourceContext } = getWrapper({}, false)
    await result.load('a$b!c')
    expect(getResourceContext).not.toHaveBeenCalled()
    expect(unref(result.hasFailed)).toBe(true)
  })
  it('gives the memory back', async () => {
    const { result, webdav, wrapper } = getWrapper({ mimeType: 'application/pdf' })
    await result.load('a$b!c')
    wrapper.unmount()
    expect(webdav.revokeUrl).toHaveBeenCalledWith('https://cloud.example/file')
  })
  it('keeps scaled images, they belong to a cache and get shown again', async () => {
    const { result, webdav, loadPreview, wrapper } = getWrapper({ mimeType: 'image/png' })
    loadPreview.mockResolvedValue('blob:cached')
    await result.load('a$b!c')
    wrapper.unmount()
    expect(webdav.revokeUrl).not.toHaveBeenCalledWith('blob:cached')
  })
  it('gives the memory back if the file arrives too late', async () => {
    const { result, webdav, wrapper } = getWrapper({ mimeType: 'application/pdf' })
    const loading = result.load('a$b!c')
    wrapper.unmount()
    await loading
    expect(webdav.revokeUrl).toHaveBeenCalledWith('https://cloud.example/file')
    expect(unref(result.preview)).toBeNull()
  })
})

function getWrapper(file: Partial<Resource>, userContextReady = true) {
  const getResourceContext = vi.fn().mockResolvedValue({
    space: mock<SpaceResource>(),
    resource: { fileId: 'a$b!c', ...file },
    path: '/films/tour'
  })
  vi.mocked(useGetResourceContext).mockReturnValue({ getResourceContext })
  const loadPreview = vi.fn().mockResolvedValue(undefined)
  vi.mocked(useLoadPreview).mockReturnValue({ loadPreview } as any)

  const mocks = defaultComponentMocks()
  const { webdav } = mocks.$clientService
  webdav.getFileUrl.mockResolvedValue('https://cloud.example/file')

  let result: ReturnType<typeof useFilePreview>
  const wrapper = getComposableWrapper(
    () => {
      result = useFilePreview()
    },
    {
      mocks,
      provide: mocks,
      pluginOptions: { piniaOptions: { authState: { userContextReady } } }
    }
  )
  return { result, wrapper, webdav, loadPreview, getResourceContext }
}
