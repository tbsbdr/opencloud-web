import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { Column, Columns } from '../../../../src/editor/extensions/columns'

function getEditor(content = '<p></p>') {
  return new Editor({ extensions: [StarterKit, Column, Columns], content })
}

describe('columns', () => {
  it('starts with the cursor in the first column', () => {
    const editor = getEditor()
    editor.commands.insertColumns(3)
    editor.commands.insertContent('Left')
    const emptyColumn = { type: 'column', content: [{ type: 'paragraph' }] }
    expect(editor.getJSON().content[0]).toEqual({
      type: 'columns',
      content: [
        {
          type: 'column',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Left' }] }]
        },
        emptyColumn,
        emptyColumn
      ]
    })
  })
  it('survives a copy and paste', () => {
    const editor = getEditor()
    editor.commands.insertColumns(2)
    editor.commands.insertContent('Left')
    expect(getEditor(editor.getHTML()).getJSON()).toEqual(editor.getJSON())
  })
})
