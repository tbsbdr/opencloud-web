import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { FileCard } from '../../../../src/editor/extensions/fileCard'

const file = {
  fileId: 'a$b!c',
  name: 'Plan "A".pdf',
  privateLink: 'https://cloud.example/f/a$b!c',
  mimeType: 'application/pdf'
}

function getEditor(content = '') {
  return new Editor({
    extensions: [StarterKit.configure({ trailingNode: false }), FileCard],
    content
  })
}
function getTypes(editor: Editor) {
  return editor.getJSON().content.map(({ type }) => type)
}

describe('file card', () => {
  it('replaces an empty line and goes on below', () => {
    const editor = getEditor()
    editor.commands.insertFileCards([file, file])
    editor.view.dispatch(editor.state.tr.insertText('More'))
    expect(getTypes(editor)).toEqual(['fileCard', 'fileCard', 'paragraph'])
    expect(editor.getText()).toContain('More')
  })
  it('does not take the text at the position apart', () => {
    const editor = getEditor('<p>One</p><p>Two</p>')
    editor.commands.insertFileCards([file], 2)
    expect(getTypes(editor)).toEqual(['paragraph', 'fileCard', 'paragraph'])
    expect(editor.state.doc.firstChild.textContent).toBe('One')
  })
  it('stays inside of a list', () => {
    const editor = getEditor('<ul><li><p>One</p></li></ul>')
    editor.commands.insertFileCards([file], 4)
    const item = editor.state.doc.firstChild.firstChild
    expect(item.children.map(({ type }) => type.name)).toEqual([
      'paragraph',
      'fileCard',
      'paragraph'
    ])
  })
  it('survives a copy and paste', () => {
    const editor = getEditor()
    editor.commands.insertFileCards([file])
    expect(editor.getJSON().content[0].attrs).toEqual({
      fileId: file.fileId,
      name: file.name,
      href: file.privateLink,
      mimeType: file.mimeType,
      display: 'preview',
      range: ''
    })
    expect(getEditor(editor.getHTML()).getJSON()).toEqual(editor.getJSON())
  })
  it('never links to a script, whatever the file says', () => {
    const editor = getEditor()
    editor.commands.insertFileCards([{ ...file, privateLink: 'javascript:alert(1)' }])
    expect(editor.getHTML()).toContain('Plan')
    expect(editor.getHTML()).not.toContain('javascript')
  })
  it('ignores broken cards', () => {
    expect(getTypes(getEditor('<div data-file-card="{">Text</div>'))).toEqual(['paragraph'])
  })
})
