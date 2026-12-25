import { describe, expect, it } from 'vitest'
import { fitWithin, parseMeta, placeInOrder, sortByOrder } from '../../../src/composables/pageTree'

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
