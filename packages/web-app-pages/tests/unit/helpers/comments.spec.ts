import { getCommentThreads, removeComments } from '../../../src/helpers/comments'

const comment = (at: string, options = {}) => ({
  author: 'Ada',
  authorId: 'a',
  text: at,
  at,
  ...options
})

describe('getCommentThreads', () => {
  it('puts answers below their comment, in the order of time', () => {
    const threads = getCommentThreads({
      icon: '🚀',
      'comment:3': comment('3', { replyTo: '1' }),
      'comment:2': comment('2', { replyTo: '1' }),
      'comment:1': comment('1', { quote: 'text' }),
      'comment:4': comment('4', { quote: 'other', resolved: true })
    })
    expect(Object.keys(threads)).toEqual(['1', '4'])
    expect(threads['1']).toMatchObject({ quote: 'text', resolved: false })
    expect(threads['1'].messages.map(({ id }) => id)).toEqual(['1', '2', '3'])
    expect(threads['4'].resolved).toBe(true)
  })
  it('leaves out what is broken', () => {
    expect(getCommentThreads({ 'comment:1': null, 'comment:2': 'x', 'comment:3': {} })).toEqual({})
  })
})

describe('removeComments', () => {
  const marks = [{ type: 'comment', attrs: { id: '1' } }, { type: 'bold' }]
  it('removes comments and their marks, and nothing else', () => {
    const note = {
      type: 'doc',
      content: [{ type: 'text', text: 'a', marks }],
      properties: { icon: '🚀', 'comment:1': comment('1') }
    }
    expect(JSON.parse(removeComments(JSON.stringify(note)))).toEqual({
      type: 'doc',
      content: [{ type: 'text', text: 'a', marks: [{ type: 'bold' }] }],
      properties: { icon: '🚀' }
    })
  })
  it('leaves other formats alone', () => {
    expect(removeComments('# text')).toBe('# text')
  })
})
