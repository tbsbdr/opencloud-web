import { mock } from 'vitest-mock-extended'
import { ref, unref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { HttpError, Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useMessages } from '@opencloud-eu/web-pkg'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useCoverStyle } from '../../../src/composables/useCoverStyle'
import { usePageCover } from '../../../src/composables/usePageCover'
import type { PageMeta } from '../../../src/helpers/folderMeta'

const photo = new File(['x'], 'photo.png')

describe('usePageCover', () => {
  it('shows a small version of an image', async () => {
    const { coverStyle, loadPreview, webdav } = setup({ cover: 'file:image' })
    await flushPromises()
    expect(vi.mocked(webdav.getFileInfo).mock.lastCall[1]).toEqual({ fileId: 'image' })
    expect(loadPreview.mock.lastCall[0]).toMatchObject({ processor: 'fit' })
    expect(unref(coverStyle)).toEqual({ backgroundImage: 'url("blob:image")' })
  })
  it('shows nothing when the image is gone', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { coverStyle, webdav, meta } = setup({})
    vi.mocked(webdav.getFileInfo).mockRejectedValue(new Error())
    meta.value = { cover: 'file:gone' }
    await flushPromises()
    expect(unref(coverStyle)).toBeNull()
  })
  it('does not show the image of the page before', async () => {
    const { coverStyle, meta } = setup({ cover: 'file:image' })
    meta.value = { cover: 'color:#cfe6f1' }
    await flushPromises()
    expect(unref(coverStyle)).toEqual({ backgroundColor: '#cfe6f1' })
    meta.value = {}
    expect(unref(coverStyle)).toBeNull()
  })
  it('asks a public link for no image', async () => {
    const { webdav } = setup({ cover: 'file:image' }, 'public')
    await flushPromises()
    expect(webdav.getFileInfo).not.toHaveBeenCalled()
  })

  it('shows the preview of a file without a cover', async () => {
    const file = mock<Resource>({ id: 'photo', isInVault: false })
    const { coverStyle, loadPreview } = setupStyle({ file })
    await flushPromises()
    expect(loadPreview.mock.lastCall[0].resource.id).toBe('photo')
    expect(unref(coverStyle)).toEqual({ backgroundImage: 'url("blob:image")' })
  })
  it.each([
    { name: 'with a cover', cover: 'color:#cfe6f1', isInVault: false },
    { name: 'in a vault', cover: '', isInVault: true }
  ])('needs no preview of a file $name', async ({ cover, isInVault }) => {
    const { loadPreview } = setupStyle({ cover, file: mock<Resource>({ isInVault }) })
    await flushPromises()
    expect(loadPreview).not.toHaveBeenCalled()
  })

  describe('upload', () => {
    it('stores the image in the space, also if the folder is there already', async () => {
      const { uploadCover, decorate, webdav } = setup({})
      vi.mocked(webdav.createFolder).mockRejectedValue(getError(405))
      await uploadCover(photo)
      const [, { path, overwrite }] = vi.mocked(webdav.putFileContents).mock.lastCall
      expect(path).toMatch(/^\/\.pages\/cover-\d+\.png$/)
      expect(overwrite).toBe(false)
      expect(decorate).toHaveBeenCalledWith({ cover: 'file:new' })
    })
    it('tells when it failed and changes nothing', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const { uploadCover, decorate, isUploading, showErrorMessage, webdav } = setup({})
      vi.mocked(webdav.createFolder).mockRejectedValue(getError(507))
      await uploadCover(photo)
      expect(showErrorMessage).toHaveBeenCalledTimes(1)
      expect(decorate).not.toHaveBeenCalled()
      expect(unref(isUploading)).toBe(false)
    })
  })
})

function getError(statusCode: number) {
  return new HttpError('', { status: statusCode } as Response, statusCode)
}

function setupStyle({ cover, file }: { cover?: string; file?: Resource }) {
  const mocks = defaultComponentMocks()
  const loadPreview = vi.mocked(mocks.$previewService.loadPreview)
  loadPreview.mockResolvedValue('blob:image')
  const space = { id: 'space', driveType: 'personal' } as SpaceResource
  let result: ReturnType<typeof useCoverStyle>
  getComposableWrapper(
    () => {
      result = useCoverStyle({ space: () => space, cover: () => cover, file: () => file })
    },
    { mocks, provide: mocks }
  )
  return { ...result, loadPreview }
}

function setup(initialMeta: PageMeta, driveType = 'personal') {
  const space = { id: 'space', driveType } as SpaceResource
  const meta = ref(initialMeta)
  const decorate = vi.fn(() => Promise.resolve())
  const mocks = defaultComponentMocks()
  const { webdav } = mocks.$clientService
  vi.mocked(webdav.getFileInfo).mockResolvedValue(mock<Resource>({ id: 'image' }))
  vi.mocked(webdav.putFileContents).mockResolvedValue(mock<Resource>({ fileId: 'new' }))
  const loadPreview = vi.mocked(mocks.$previewService.loadPreview)
  loadPreview.mockResolvedValue('blob:image')

  let result: ReturnType<typeof usePageCover>
  let showErrorMessage: ReturnType<typeof useMessages>['showErrorMessage']
  getComposableWrapper(
    () => {
      result = usePageCover({ space: () => space, meta: () => unref(meta), decorate })
      showErrorMessage = useMessages().showErrorMessage
    },
    { mocks, provide: mocks }
  )
  return { ...result, meta, decorate, webdav, loadPreview, showErrorMessage }
}
