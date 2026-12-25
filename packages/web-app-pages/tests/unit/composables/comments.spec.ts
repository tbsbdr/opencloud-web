import { describe, expect, it } from 'vitest'
import { parseThreads, commentsPath } from '../../../src/composables/comments'

describe('comments', () => {
  it('parses threads defensively and builds a safe path', () => {
    expect(
      parseThreads('{"threads":{"a":{"quote":"q","resolved":false,"messages":[]}}}').a.quote
    ).toBe('q')
    expect(parseThreads('not json')).toEqual({})
    expect(parseThreads(null)).toEqual({})
    expect(commentsPath('a$b!c')).toBe('/.pages/comments-a_b_c.json')
  })
})
