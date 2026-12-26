import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { createLinkExtension } from '../../../../src/editor/extensions/link'
import { getWebUrl, LinkCard } from '../../../../src/editor/extensions/linkCard'

function getEditor(content: string) {
  return new Editor({
    extensions: [
      StarterKit.configure({ link: false, trailingNode: false }),
      createLinkExtension(),
      LinkCard
    ],
    content
  })
}
const link = '<a href="https://opencloud.eu/">https://opencloud.eu/</a>'

describe('getWebUrl', () => {
  it('lets addresses of websites through and nothing else', () => {
    expect(getWebUrl('https://cloud.example/f/a$b!c')).toBe('https://cloud.example/f/a$b!c')
    for (const value of ['javascript:alert(1)', 'data:text/html,x', 'mailto:a@b.c', '#top', null]) {
      expect(getWebUrl(value)).toBe('')
    }
  })
})

describe('link card', () => {
  it('replaces a paragraph that is only the link', () => {
    const editor = getEditor(`<p>Before</p><p>${link}</p><p>After</p>`)
    editor.chain().setTextSelection(12).turnLinkIntoCard().run()
    expect(editor.getJSON().content.map(({ type }) => type)).toEqual([
      'paragraph',
      'linkCard',
      'paragraph'
    ])
    expect(editor.getJSON().content[1].attrs).toEqual({ url: 'https://opencloud.eu/', title: '' })
  })
  it('keeps the text around the link', () => {
    const editor = getEditor(`<p>See ${link} for more</p>`)
    editor.chain().setTextSelection(8).turnLinkIntoCard().run()
    expect(editor.getText()).toContain('See')
    expect(editor.getText()).toContain('for more')
    expect(editor.getJSON().content[1].type).toBe('linkCard')
  })
  it.each([
    { name: 'the text behind it', content: `<p>${link}</p><p>After</p>`, expected: 'More After' },
    { name: 'a new line at the end', content: `<p>${link}</p>`, expected: 'More ' }
  ])('goes on in $name', ({ content, expected }) => {
    const editor = getEditor(content)
    editor.chain().setTextSelection(3).turnLinkIntoCard().run()
    editor.view.dispatch(editor.state.tr.insertText('More '))
    const [card, paragraph, ...others] = editor.getJSON().content
    expect(card.type).toBe('linkCard')
    expect(paragraph.content).toEqual([{ type: 'text', text: expected }])
    expect(others).toEqual([])
  })
  it('does nothing without a link', () => {
    expect(getEditor('<p>Text</p>').commands.turnLinkIntoCard()).toBe(false)
  })
  it('survives a copy and paste', () => {
    const editor = getEditor('<p><a href="https://opencloud.eu/">OpenCloud</a></p>')
    editor.chain().setTextSelection(3).turnLinkIntoCard().run()
    expect(getEditor(editor.getHTML()).getJSON()).toEqual(editor.getJSON())
  })
  it('never links to a script, whatever the file says', () => {
    const editor = getEditor('')
    editor.commands.setContent({
      type: 'doc',
      content: [{ type: 'linkCard', attrs: { url: 'javascript:alert(1)', title: 'x' } }]
    })
    expect(editor.getHTML()).not.toContain('javascript')
  })
})
