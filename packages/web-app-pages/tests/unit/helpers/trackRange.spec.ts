import * as Y from 'yjs'
import { ref, unref } from 'vue'
import { type TextEditorInstance, useTextEditor } from '@opencloud-eu/web-pkg/editor'
import { getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { type Editor, trackRange } from '../../../src/helpers/trackRange'

describe('trackRange', () => {
  it('finds the text again after others wrote in the same paragraph', () => {
    const [mine, theirs] = [new Y.Doc(), new Y.Doc()]
    const [me, other] = [mine, theirs].map(createEditor)
    me.commands.setContent('<p>one two three</p>')
    Y.applyUpdate(theirs, Y.encodeStateAsUpdate(mine))

    const range = trackRange(me, { from: 5, to: 8 })
    other.commands.insertContentAt(1, 'now ')
    other.commands.insertContentAt(18, ' four')
    Y.applyUpdate(mine, Y.encodeStateAsUpdate(theirs))

    expect(me.getText()).toBe('now one two three four')
    const { from, to } = range.getRange()
    expect(me.state.doc.textBetween(from, to)).toBe('two')
  })
  it('tells when the text is gone', () => {
    const editor = createEditor(new Y.Doc())
    editor.commands.setContent('<p>one two three</p>')
    const range = trackRange(editor, { from: 5, to: 8 })
    editor.commands.deleteRange({ from: 4, to: 9 })
    expect(range.getRange()).toBeNull()
  })
})

function createEditor(ydoc: Y.Doc): Editor {
  let editor: TextEditorInstance
  getComposableWrapper(() => {
    editor = useTextEditor({ contentType: 'tiptap-json', modelValue: ref(''), ydoc })
  })
  return unref(editor.editor)
}
