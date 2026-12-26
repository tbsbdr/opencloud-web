import type { Resource } from '@opencloud-eu/web-client'
import { parseFolderMeta, placePage, sortPages } from '../../../src/helpers/folderMeta'

function getPage(name: string, isFolder = false) {
  return { fileId: name, name, isFolder } as Resource
}

describe('folderMeta', () => {
  it('reads order and icons and keeps everything else', () => {
    const content = JSON.stringify({ order: ['a', 1], pages: { a: { icon: '🚀', x: 1 } }, y: 2 })
    expect(parseFolderMeta(content)).toEqual({
      order: ['a'],
      pages: { a: { icon: '🚀', x: 1 } },
      y: 2
    })
  })
  it('leaves out icons that are no text', () => {
    const { pages } = parseFolderMeta('{"pages":{"a":{"icon":{}},"b":null}}')
    expect(pages).toEqual({ a: {} })
  })
  it('throws for a broken file', () => {
    expect(() => parseFolderMeta('{"order":')).toThrow()
  })
  it('sorts pages without a place behind the others, folders first', () => {
    const pages = ['Note 10', 'Note 2', 'z', 'a'].map((name) => getPage(name))
    const sorted = sortPages([...pages, getPage('folder', true)], ['z', 'gone', 'a'])
    expect(sorted.map(({ name }) => name)).toEqual(['z', 'a', 'folder', 'Note 2', 'Note 10'])
  })
  it.each([
    { target: 'a', position: 'before', expected: ['c', 'a', 'b'] },
    { target: 'a', position: 'after', expected: ['a', 'c', 'b'] },
    { target: 'gone', position: 'after', expected: ['a', 'b', 'c'] }
  ] as const)('places a page $position $target', ({ target, position, expected }) => {
    expect(placePage(['a', 'b', 'c'], 'c', target, position)).toEqual(expected)
  })
})
