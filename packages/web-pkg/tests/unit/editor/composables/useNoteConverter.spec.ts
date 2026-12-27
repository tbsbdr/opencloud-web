import { getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useNoteConverter } from '../../../../src/editor'

function setup() {
  let converter: ReturnType<typeof useNoteConverter>
  getComposableWrapper(() => {
    converter = useNoteConverter()
  })
  return converter
}

describe('useNoteConverter', () => {
  it('turns HTML into a note', () => {
    const { content } = setup().htmlToNote(
      '<h2>Goals</h2><p>All</p><ul><li>One</li></ul><table><tr><th>A</th></tr></table>'
    )
    expect(content.map(({ type }) => type)).toEqual(['heading', 'paragraph', 'bulletList', 'table'])
  })
  it('keeps the text of what a note does not know, but nothing unsafe', () => {
    const { content } = setup().htmlToNote(
      '<article><p><blink>Hi</blink> <a href="javascript:alert(1)">there</a></p></article><script>x</script>'
    )
    expect(JSON.stringify(content)).not.toContain('javascript')
    expect(content).toHaveLength(1)
    expect(content[0].content.map(({ text }) => text).join('')).toBe('Hi there')
  })
  it('turns Markdown into a note', () => {
    const { content } = setup().markdownToNote('# Title\n\n- [x] done\n\n**bold**')
    expect(content.map(({ type }) => type)).toEqual(['heading', 'taskList', 'paragraph'])
  })
})
