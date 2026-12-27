import { TextSelection, type Transaction } from '@tiptap/pm/state'

/** After inserting `name`, put the cursor into its first text block (insertContent leaves it at the end). */
export function selectStartOf(name: string) {
  return ({ tr }: { tr: Transaction }) => {
    const { $from } = tr.selection
    for (let d = $from.depth; d > 0; d--) {
      if ($from.node(d).type.name === name) {
        tr.setSelection(TextSelection.near(tr.doc.resolve($from.start(d))))
        return true
      }
    }
    return true
  }
}
