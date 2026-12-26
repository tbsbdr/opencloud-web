import { ref, unref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { publishTransferFinished, TransferData, TransferType } from '@opencloud-eu/web-pkg'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useFolderFiles } from '../../../src/composables/useFolderFiles'

const space = { id: 'space' } as SpaceResource
const folder = { id: 'sub', path: '/wiki/sub', isFolder: true } as Resource

function getFile(name: string, isFolder = false) {
  return { id: name, fileId: name, name, isFolder, path: `/wiki/sub/${name}` } as Resource
}

describe('useFolderFiles', () => {
  it('waits until somebody needs the files', async () => {
    const { files, isEnabled, webdav } = setup({ isEnabled: false })
    await flushPromises()
    expect(webdav.listFiles).not.toHaveBeenCalled()
    isEnabled.value = true
    await flushPromises()
    expect(unref(files).map(({ name }) => name)).toEqual(['a.ocnote'])
  })
  it('loads nothing that is known', async () => {
    const { files, webdav } = setup({ known: [getFile('b.md'), getFile('_index.md')] })
    await flushPromises()
    expect(webdav.listFiles).not.toHaveBeenCalled()
    expect(unref(files).map(({ name }) => name)).toEqual(['b.md'])
  })
  it('follows files that move into and out of the folder, not others', async () => {
    const { webdav } = setup()
    await flushPromises()
    move('/other/x.md', '/another')
    await flushPromises()
    expect(webdav.listFiles).toHaveBeenCalledTimes(1)
    move('/other/x.md', '/wiki/sub')
    await flushPromises()
    expect(webdav.listFiles).toHaveBeenCalledTimes(2)
    move('/wiki/sub/x.md', '/other')
    await flushPromises()
    expect(webdav.listFiles).toHaveBeenCalledTimes(3)
  })
  it('stops when it is not needed anymore', async () => {
    const { webdav, wrapper } = setup()
    await flushPromises()
    wrapper.unmount()
    move('/other/x.md', '/wiki/sub')
    await flushPromises()
    expect(webdav.listFiles).toHaveBeenCalledTimes(1)
  })
  it('tells when the folder could not be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { hasFailed } = setup({ error: new Error() })
    await flushPromises()
    expect(unref(hasFailed)).toBe(true)
  })
})

function move(path: string, targetPath: string) {
  publishTransferFinished({
    transferData: [
      {
        resource: { id: 'x', path } as Resource,
        sourceSpace: space,
        targetSpace: space,
        targetFolder: { path: targetPath } as Resource,
        path: `${targetPath}/x.md`,
        overwrite: false,
        transferType: TransferType.MOVE
      } as TransferData
    ],
    successful: [{ id: 'x' } as Resource]
  })
}

function setup({
  known,
  error,
  ...options
}: { known?: Resource[]; error?: Error; isEnabled?: boolean } = {}) {
  const isEnabled = ref(options.isEnabled ?? true)
  const mocks = defaultComponentMocks()
  const { webdav } = mocks.$clientService
  const children = [getFile('a.ocnote'), getFile('deeper', true), getFile('_index.ocnote')]
  if (error) {
    webdav.listFiles.mockRejectedValue(error)
  } else {
    webdav.listFiles.mockResolvedValue({ resource: folder, children })
  }
  let result: ReturnType<typeof useFolderFiles>
  const wrapper = getComposableWrapper(
    () => {
      result = useFolderFiles({
        space: () => space,
        folder: () => folder,
        known: () => known,
        isEnabled: () => unref(isEnabled)
      })
    },
    { mocks, provide: mocks }
  )
  return { ...result, isEnabled, webdav, wrapper }
}
