import { mock } from 'vitest-mock-extended'
import { HttpError, SpaceResource } from '@opencloud-eu/web-client'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useJsonFile } from '../../../../src/composables/resources'

const file = {
  space: mock<SpaceResource>(),
  path: '/a.json',
  parse: (content: string) => JSON.parse(content) as number[],
  createEmpty: () => [] as number[]
}
const getError = (status: number) => new HttpError('', undefined, status)

function getInstance() {
  const mocks = defaultComponentMocks()
  let result: ReturnType<typeof useJsonFile>
  getComposableWrapper(() => (result = useJsonFile()), { mocks, provide: mocks })
  return { ...result, webdav: vi.mocked(mocks.$clientService.webdav) }
}

describe('useJsonFile', () => {
  it('creates a missing file, without overwriting one of somebody else', async () => {
    const { changeJson, webdav } = getInstance()
    webdav.getFileContents.mockRejectedValue(getError(404))
    expect(await changeJson(file, (data) => data.push(1))).toEqual([1])
    expect(webdav.putFileContents).toHaveBeenCalledExactlyOnceWith(file.space, {
      path: file.path,
      content: '[1]',
      overwrite: false
    })
  })
  it('repeats the change on top of what somebody else wrote meanwhile', async () => {
    const { changeJson, webdav } = getInstance()
    webdav.getFileContents
      .mockResolvedValueOnce({ body: '[1]', headers: { ETag: 'old' } })
      .mockResolvedValueOnce({ body: '[1,2]', headers: { ETag: 'new' } })
    webdav.putFileContents.mockRejectedValueOnce(getError(412))
    expect(await changeJson(file, (data) => data.push(3))).toEqual([1, 2, 3])
    expect(webdav.putFileContents).toHaveBeenLastCalledWith(file.space, {
      path: file.path,
      content: '[1,2,3]',
      previousEntityTag: 'new'
    })
  })
  it('gives up after an other error', async () => {
    const { changeJson, webdav } = getInstance()
    webdav.getFileContents.mockResolvedValue({ body: '[]', headers: { ETag: 'e' } })
    webdav.putFileContents.mockRejectedValue(getError(507))
    await expect(changeJson(file, () => undefined)).rejects.toThrow()
    expect(webdav.putFileContents).toHaveBeenCalledOnce()
  })
})
