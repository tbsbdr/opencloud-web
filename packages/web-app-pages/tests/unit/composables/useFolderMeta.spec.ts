import { mock } from 'vitest-mock-extended'
import { flushPromises } from '@vue/test-utils'
import { HttpError, SpaceResource } from '@opencloud-eu/web-client'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import type { FolderMeta } from '../../../src/helpers/folderMeta'
import { useFolderMeta } from '../../../src/composables/useFolderMeta'

let spaceCount = 0

describe('useFolderMeta', () => {
  it('knows nothing about a folder without the file', async () => {
    const { getMeta, loadMeta, space, webdav } = setup()
    await loadMeta(space, '/', { exists: false })
    expect(getMeta(space.id, '/')).toEqual({ order: [], pages: {} })
    expect(webdav.getFileContents).not.toHaveBeenCalled()
  })
  it('creates the file with the first change', async () => {
    const { updateMeta, space, webdav } = setup()
    await updateMeta(space, '/wiki', (meta) => (meta.order = ['a']))
    expect(webdav.putFileContents).toHaveBeenCalledWith(space, {
      path: '/wiki/.pages.json',
      content: '{"order":["a"],"pages":{}}',
      overwrite: false
    })
  })
  it('shows a change before it is stored', async () => {
    const { getMeta, updateMeta, space } = setup()
    const update = updateMeta(space, '/', (meta) => (meta.order = ['a']))
    expect(getMeta(space.id, '/').order).toEqual(['a'])
    await update
  })
  it('adds a change to the one somebody else made meanwhile', async () => {
    const { getMeta, updateMeta, space, files } = setup({ '/.pages.json': '{"order":["a"]}' })
    files.onNextWrite = () => {
      files.set('/.pages.json', '{"order":["a","b"],"pages":{}}')
      return 412
    }
    await updateMeta(space, '/', ({ order }) => order.push('c'))
    expect(files.read('/.pages.json').order).toEqual(['a', 'b', 'c'])
    expect(getMeta(space.id, '/').order).toEqual(['a', 'b', 'c'])
  })
  it('writes the changes of a folder one after the other', async () => {
    const { updateMeta, space, files } = setup()
    await Promise.all(
      ['a', 'b', 'c'].map((id) => updateMeta(space, '/', ({ order }) => order.push(id)))
    )
    expect(files.read('/.pages.json').order).toEqual(['a', 'b', 'c'])
  })
  it('does not let a running load take back a change', async () => {
    const { getMeta, loadMeta, updateMeta, space } = setup({ '/.pages.json': '{"order":["a"]}' })
    const update = updateMeta(space, '/', (meta) => (meta.order = ['b']))
    await Promise.all([loadMeta(space, '/'), update])
    expect(getMeta(space.id, '/').order).toEqual(['b'])
  })
  it('never overwrites a broken file', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { getMeta, updateMeta, space, webdav } = setup({ '/.pages.json': '{"order":["a"' })
    await expect(updateMeta(space, '/', (meta) => (meta.order = ['b']))).rejects.toThrow()
    expect(webdav.putFileContents).not.toHaveBeenCalled()
    expect(getMeta(space.id, '/').order).toEqual([])
  })
  it('shows what is stored after a change failed', async () => {
    const { getMeta, updateMeta, space, files } = setup({ '/.pages.json': '{"order":["a"]}' })
    files.onNextWrite = () => 507
    await expect(updateMeta(space, '/', (meta) => (meta.order = ['b']))).rejects.toThrow()
    expect(getMeta(space.id, '/').order).toEqual(['a'])
  })

  describe('moving pages', () => {
    const content = '{"order":["a","b"],"pages":{"a":{"icon":"🚀"}}}'

    it('takes the icons along', async () => {
      const { moveMeta, space, files } = setup({ '/.pages.json': content })
      await moveMeta(space, '/', '/sub', ['a', 'b'])
      expect(files.read('/sub/.pages.json').pages).toEqual({ a: { icon: '🚀' } })
      expect(files.read('/.pages.json').pages).toEqual({})
    })
    it('finds the old place and icon again when it gets undone', async () => {
      const { getMeta, moveMeta, space, files } = setup({ '/.pages.json': content })
      await moveMeta(space, '/', '/sub', ['a'])
      await moveMeta(space, '/sub', '/', ['a'])
      expect(files.read('/.pages.json')).toEqual(JSON.parse(content))
      expect(getMeta(space.id, '/').order).toEqual(['a', 'b'])
    })
    it('writes nothing for pages without an icon', async () => {
      const { moveMeta, space, webdav } = setup({ '/.pages.json': content })
      await moveMeta(space, '/', '/sub', ['b'])
      await flushPromises()
      expect(webdav.putFileContents).not.toHaveBeenCalled()
    })
  })
})

function getError(statusCode: number) {
  return new HttpError('', { status: statusCode } as Response, statusCode)
}

function setup(contents: Record<string, string> = {}) {
  // what is known about folders is shared, so every test has its own space
  const space = mock<SpaceResource>({ id: `space-${spaceCount++}` })
  const store = new Map(Object.entries(contents).map(([path, body]) => [path, { body, etag: '1' }]))
  const files = {
    onNextWrite: null as (() => number) | null,
    set: (path: string, body: string) => {
      store.set(path, { body, etag: `${Number(store.get(path)?.etag ?? 0) + 1}` })
    },
    read: (path: string) => JSON.parse(store.get(path).body) as FolderMeta
  }

  const mocks = defaultComponentMocks()
  const { webdav } = mocks.$clientService
  vi.mocked(webdav.getFileContents).mockImplementation((_space, { path }) => {
    const file = store.get(path)
    return file
      ? Promise.resolve({ body: file.body, headers: { ETag: file.etag } } as any)
      : Promise.reject(getError(404))
  })
  vi.mocked(webdav.putFileContents).mockImplementation(
    (_space, { path, content, previousEntityTag }) => {
      const failure = files.onNextWrite?.()
      files.onNextWrite = null
      if (failure || (store.get(path)?.etag ?? undefined) !== previousEntityTag) {
        return Promise.reject(getError(failure || 412))
      }
      files.set(path, content as string)
      return Promise.resolve(undefined)
    }
  )

  let result: ReturnType<typeof useFolderMeta>
  getComposableWrapper(
    () => {
      result = useFolderMeta()
    },
    { mocks, provide: mocks }
  )
  return { ...result, space, webdav, files }
}
