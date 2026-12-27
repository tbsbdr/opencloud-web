import { getCommentsFileName, parseComments } from '../../../src/helpers/comments'

describe('comments', () => {
  it('names the file after the page', () => {
    expect(getCommentsFileName('a$b!c-1')).toBe('comments-a_b_c-1.json')
  })
  it('leaves out broken threads and keeps what it does not know', () => {
    const thread = { quote: 'q', resolved: false, messages: [] as unknown[] }
    const content = JSON.stringify({ version: 2, threads: { a: thread, b: null, c: {} } })
    expect(parseComments(content)).toEqual({ version: 2, threads: { a: thread } })
    expect(parseComments('{}')).toEqual({ threads: {} })
  })
  it('refuses a broken file, so it does not get overwritten', () => {
    expect(() => parseComments('{"threads":')).toThrow()
  })
})
