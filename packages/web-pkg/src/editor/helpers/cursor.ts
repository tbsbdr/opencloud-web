import { type EditorState, TextSelection, type Transaction } from '@tiptap/pm/state'

/**
 * Puts the cursor into the line behind a block that can't hold it, e.g. a card. Otherwise the
 * block stays selected and the next key replaces it.
 */
export function setCursorBehind(tr: Transaction, { schema }: EditorState, position: number) {
  if (!tr.doc.resolve(position).nodeAfter?.isTextblock) {
    tr.insert(position, schema.nodes.paragraph.create())
  }
  tr.setSelection(TextSelection.create(tr.doc, position + 1)).scrollIntoView()
}
