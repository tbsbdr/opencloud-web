import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { Details, DetailsContent, DetailsSummary } from '../../../../src/editor/extensions/details'

function getEditor(content = '<p></p>') {
  return new Editor({
    extensions: [
      StarterKit,
      Details.configure({ toggleLabel: 'Toggle' }),
      DetailsSummary,
      DetailsContent
    ],
    content
  })
}

describe('details', () => {
  it('starts with the cursor in the title', () => {
    const editor = getEditor()
    editor.commands.insertDetails()
    editor.commands.insertContent('Costs')
    expect(editor.getJSON().content[0]).toEqual({
      type: 'details',
      content: [
        { type: 'detailsSummary', content: [{ type: 'text', text: 'Costs' }] },
        { type: 'detailsContent', content: [{ type: 'paragraph' }] }
      ]
    })
  })
  it('goes from the title into the content on Enter', () => {
    const editor = getEditor()
    editor.commands.insertDetails()
    const enter = new KeyboardEvent('keydown', { key: 'Enter' })
    editor.view.someProp('handleKeyDown', (handle) => handle(editor.view, enter))
    editor.commands.insertContent('100')
    expect(editor.state.selection.$from.node(-1).type.name).toBe('detailsContent')
    expect(editor.getText()).toContain('100')
  })
  it('folds for the reader without changing the document', () => {
    const editor = getEditor()
    editor.commands.insertDetails()
    const before = editor.getJSON()
    const toggle = editor.view.dom.querySelector<HTMLButtonElement>('.oc-details-toggle')

    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(toggle.getAttribute('aria-label')).toBe('Toggle')
    toggle.click()
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(editor.getJSON()).toEqual(before)
  })
  it('leaves Enter on the button to the button', () => {
    const editor = getEditor()
    editor.commands.insertDetails()
    const before = editor.getJSON()
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    editor.view.dom.querySelector('.oc-details-toggle').dispatchEvent(enter)
    expect(enter.defaultPrevented).toBe(false)
    expect(editor.getJSON()).toEqual(before)
  })
  it('reads the section elements of web pages', () => {
    const editor = getEditor('<details><summary>Costs</summary><p>100</p></details>')
    expect(editor.getJSON().content[0].content.map(({ type }) => type)).toEqual([
      'detailsSummary',
      'detailsContent'
    ])
  })
})
