import { describe, expect, it } from 'vitest'
import {
  fitWithin,
  pageRoute,
  parseMeta,
  placeInOrder,
  sortByOrder,
  titleOf,
  visibleChildren
} from '../../../src/composables/pageTree'

const r = (fileId: string, name: string) => ({ fileId, name })

describe('sortByOrder', () => {
  it('keeps manual order, appends unknown items alphabetically, ignores stale ids', () => {
    const items = [r('c', 'Charlie'), r('a', 'Alpha'), r('n2', 'Zulu'), r('n1', 'Bravo')]
    expect(sortByOrder(items, ['gone', 'c', 'a']).map((x) => x.fileId)).toEqual([
      'c',
      'a',
      'n1',
      'n2'
    ])
  })
})

describe('placeInOrder', () => {
  it('moves before and after a target, or to the end', () => {
    expect(placeInOrder(['a', 'b', 'c'], 'c', 'a', 'before')).toEqual(['c', 'a', 'b'])
    expect(placeInOrder(['a', 'b', 'c'], 'a', 'b', 'after')).toEqual(['b', 'a', 'c'])
    expect(placeInOrder(['a', 'b'], 'x', null, 'after')).toEqual(['a', 'b', 'x'])
  })
})

describe('parseMeta', () => {
  it('never throws on broken input', () => {
    expect(parseMeta('{oops')).toEqual({ order: [], pages: {} })
    expect(parseMeta('{"order":[1,"a"],"pages":{"a":{"icon":"📘"}}}')).toEqual({
      order: ['a'],
      pages: { a: { icon: '📘' } }
    })
  })
})

describe('fitWithin', () => {
  it('downscales to the longest edge and never upscales', () => {
    expect(fitWithin(3200, 1600)).toEqual({ width: 1600, height: 800 })
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
  })
})

describe('visibleChildren', () => {
  it('hides dot files and the folder page, keeps the manual order', () => {
    const items = [r('b', 'B.ocnote'), r('i', '_index.ocnote'), r('m', '.pages.json'), r('a', 'A')]
    expect(visibleChildren(items, ['b']).map((x) => x.fileId)).toEqual(['b', 'a'])
  })
})

describe('titleOf', () => {
  it('names pages after their file and folder pages after their folder', () => {
    expect(titleOf('/Policies/Travel.ocnote', 'Personal')).toBe('Travel')
    expect(titleOf('/Policies/_index.ocnote', 'Personal')).toBe('Policies')
    expect(titleOf('/_index.ocnote', 'Personal')).toBe('Personal')
    expect(titleOf('/', 'Personal')).toBe('Personal')
  })
})

describe('pageRoute', () => {
  it('leaves the space root without a path', () => {
    expect(pageRoute('personal/admin', '/').params.driveAliasAndItem).toBe('personal/admin')
    expect(pageRoute('personal/admin', '/A.ocnote').params.driveAliasAndItem).toBe(
      'personal/admin/A.ocnote'
    )
  })
})
