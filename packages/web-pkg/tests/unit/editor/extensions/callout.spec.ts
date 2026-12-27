import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { Callout } from '../../../../src/editor/extensions/callout'

function getEditor(content = '<p>Mind the date</p>') {
  return new Editor({
    extensions: [
      StarterKit,
      Callout.configure({ labels: { warning: 'Warning', success: 'Success' } })
    ],
    content
  })
}

describe('callout', () => {
  it('puts a box around the block and takes it away again', () => {
    const editor = getEditor()
    editor.commands.toggleCallout('warning')
    expect(editor.getJSON().content[0]).toMatchObject({
      type: 'callout',
      attrs: { variant: 'warning' },
      content: [{ type: 'paragraph' }]
    })
    editor.commands.toggleCallout('warning')
    expect(editor.getJSON().content[0].type).toBe('paragraph')
  })
  it('changes the variant instead of nesting boxes', () => {
    const editor = getEditor()
    editor.commands.toggleCallout('info')
    editor.commands.toggleCallout('success')
    expect(editor.getJSON().content[0]).toMatchObject({
      type: 'callout',
      attrs: { variant: 'success' },
      content: [{ type: 'paragraph' }]
    })
  })
  it('tells screen readers which kind of box it is', () => {
    const editor = getEditor()
    editor.commands.toggleCallout('warning')
    const getBox = () => editor.view.dom.querySelector('[role="note"]')
    expect(getBox().getAttribute('aria-label')).toBe('Warning')
    editor.commands.toggleCallout('success')
    expect(getBox().getAttribute('aria-label')).toBe('Success')
  })
  it('survives a copy and paste', () => {
    const editor = getEditor()
    editor.commands.toggleCallout('success')
    expect(getEditor(editor.getHTML()).getJSON()).toEqual(editor.getJSON())
  })
})
