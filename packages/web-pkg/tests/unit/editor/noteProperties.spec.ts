import { parseNoteProperties } from '../../../src/editor/noteProperties'

describe('parseNoteProperties', () => {
  it('reads them from a stored note', () => {
    expect(parseNoteProperties('{"type":"doc","properties":{"icon":"🚀"}}')).toEqual({ icon: '🚀' })
  })
  it.each(['', '{"type":"doc"}', '{"properties":[1]}', '{"properties":"x"}', 'null'])(
    'finds none in %s',
    (content) => {
      expect(parseNoteProperties(content)).toEqual({})
    }
  )
  it('throws for a broken note', () => {
    expect(() => parseNoteProperties('{"type":')).toThrow()
  })
})
