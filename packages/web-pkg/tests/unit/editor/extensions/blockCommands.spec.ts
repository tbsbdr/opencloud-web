import { Editor, type Extensions } from '@tiptap/core'
import Document from '@tiptap/extension-document'
import StarterKit from '@tiptap/starter-kit'
import { BlockCommands } from '../../../../src/editor/extensions/blockCommands'
import { Frontmatter } from '../../../../src/editor/extensions/frontmatter'

describe('block commands', () => {
  let editor: Editor
  afterEach(() => editor.destroy())

  function setup(content: string, extensions: Extensions = []) {
    editor = new Editor({
      extensions: [
        StarterKit.configure({
          trailingNode: false,
          document: extensions.length ? false : undefined
        }),
        BlockCommands,
        ...extensions
      ],
      content
    })
  }
  function press(key: string, modifiers: KeyboardEventInit) {
    const event = new KeyboardEvent('keydown', { key, cancelable: true, ...modifiers })
    editor.view.someProp('handleKeyDown', (handle) => handle(editor.view, event))
  }

  it('moves the block with the cursor, which stays in its text', () => {
    setup('<p>one</p><p>two</p><p>three</p>')
    editor.commands.setTextSelection(8)
    expect(editor.commands.moveBlock('up')).toBe(true)
    expect(editor.getHTML()).toBe('<p>two</p><p>one</p><p>three</p>')
    editor.commands.insertContent('!')
    expect(editor.getHTML()).toBe('<p>tw!o</p><p>one</p><p>three</p>')

    editor.commands.moveBlock('down')
    editor.commands.insertContent('?')
    expect(editor.getHTML()).toBe('<p>one</p><p>tw!?o</p><p>three</p>')
  })
  it('moves a list as a whole and all selected blocks', () => {
    setup('<p>one</p><ul><li><p>a</p></li><li><p>b</p></li></ul><p>three</p>')
    editor.commands.setTextSelection(9)
    editor.commands.moveBlock('up')
    expect(editor.getHTML()).toBe(
      '<ul><li><p>a</p></li><li><p>b</p></li></ul><p>one</p><p>three</p>'
    )
    editor.destroy()

    setup('<p>one</p><p>two</p><p>three</p>')
    editor.commands.setTextSelection({ from: 2, to: 8 })
    editor.commands.moveBlock('down')
    expect(editor.getHTML()).toBe('<p>three</p><p>one</p><p>two</p>')
  })
  it('does not move beyond the ends of the document', () => {
    setup('<p>one</p>')
    expect(editor.commands.moveBlock('up')).toBe(false)
    expect(editor.commands.moveBlock('down')).toBe(false)
    expect(editor.getHTML()).toBe('<p>one</p>')
  })
  it('works on a selected element', () => {
    setup('<p>one</p><hr><p>three</p>')
    editor.commands.setNodeSelection(5)
    editor.commands.moveBlock('up')
    expect(editor.getHTML()).toBe('<hr><p>one</p><p>three</p>')
    editor.commands.duplicateBlock()
    expect(editor.getHTML()).toBe('<hr><hr><p>one</p><p>three</p>')
    editor.commands.deleteBlock()
    expect(editor.getHTML()).toBe('<hr><p>one</p><p>three</p>')
  })
  it('leaves an empty paragraph when nothing else is left', () => {
    setup('<h1>one</h1>')
    editor.commands.deleteBlock()
    expect(editor.getHTML()).toBe('<p></p>')
    expect(() => editor.state.doc.check()).not.toThrow()
  })
  it('keeps the metadata of a document at its top', () => {
    setup('<p>one</p>', [
      Document.extend({ content: 'block+ | (frontmatter block*)' }),
      Frontmatter
    ])
    editor.commands.setFrontmatter()
    editor.commands.setTextSelection(editor.state.doc.content.size - 1)
    expect(editor.commands.moveBlock('up')).toBe(false)
    editor.commands.setTextSelection(1)
    expect(editor.commands.duplicateBlock()).toBe(false)
    expect(editor.state.doc.firstChild.type.name).toBe('frontmatter')
  })
  it('has shortcuts', () => {
    setup('<p>one</p><p>two</p>')
    editor.commands.setTextSelection(8)
    press('ArrowUp', { altKey: true, shiftKey: true })
    expect(editor.getHTML()).toBe('<p>two</p><p>one</p>')
    press('d', { ctrlKey: true })
    expect(editor.getHTML()).toBe('<p>two</p><p>two</p><p>one</p>')
  })
})
