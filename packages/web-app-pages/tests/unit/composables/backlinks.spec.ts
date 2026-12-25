import { describe, expect, it } from 'vitest'
import { linksTo } from '../../../src/composables/backlinks'

describe('linksTo', () => {
  it('finds raw and URL-encoded private links', () => {
    const id = 'a$b!c'
    expect(linksTo('{"href":"https://x/f/a$b!c"}', id)).toBe(true)
    expect(linksTo('{"href":"https://x/f/a%24b%21c"}', id)).toBe(true)
    expect(linksTo('{"href":"https://x/f/a$b%21c"}', id)).toBe(true)
    expect(linksTo('{"href":"https://x/f/other"}', id)).toBe(false)
  })
})
