import { isPathAtOrBelow, rebasePath } from '../../../src/helpers/path'

describe('path', () => {
  it.each([
    { path: '/a/b', base: '/a', expected: true },
    { path: '/a/', base: 'a', expected: true },
    { path: '/a', base: '/', expected: true },
    { path: '/ab', base: '/a', expected: false },
    { path: '/a', base: '/a/b', expected: false }
  ])('$path is at or below $base: $expected', ({ path, base, expected }) => {
    expect(isPathAtOrBelow(path, base)).toBe(expected)
  })
  it('moves a path along with a folder above it', () => {
    expect(rebasePath('/a/b/c', '/a/b', '/x/b')).toBe('/x/b/c')
    expect(rebasePath('/a/b', '/a/b', '/x/b')).toBe('/x/b')
  })
})
