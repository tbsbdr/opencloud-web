import type { Editor } from '@tiptap/vue-3'

/** Top-level block around a document position: [start, node]. */
export function blockAt(editor: Editor, pos: number) {
  const $pos = editor.state.doc.resolve(Math.min(pos, editor.state.doc.content.size))
  if ($pos.depth === 0) {
    const node = editor.state.doc.nodeAt(pos)
    return node ? { start: pos, node } : null
  }
  return { start: $pos.before(1), node: $pos.node(1) }
}

/** Swaps the block at `pos` with its neighbour, keeping the cursor inside it. */
export function moveBlock(editor: Editor, pos: number, delta: -1 | 1) {
  const block = blockAt(editor, pos)
  if (!block) {
    return false
  }
  const { start, node } = block
  const doc = editor.state.doc
  const index = doc.resolve(start).index(0)
  const neighbour = doc.maybeChild(index + delta)
  if (!neighbour) {
    return false
  }
  const offset = editor.state.selection.from - start
  const target = delta < 0 ? start - neighbour.nodeSize : start + neighbour.nodeSize
  const tr = editor.state.tr.delete(start, start + node.nodeSize).insert(target, node)
  editor.view.dispatch(tr.scrollIntoView())
  editor.commands.setTextSelection(Math.max(target + 1, target + offset))
  return true
}

export function duplicateBlock(editor: Editor, pos: number) {
  const block = blockAt(editor, pos)
  if (!block) {
    return
  }
  const end = block.start + block.node.nodeSize
  editor.view.dispatch(editor.state.tr.insert(end, block.node.copy(block.node.content)))
}

export function deleteBlock(editor: Editor, pos: number) {
  const block = blockAt(editor, pos)
  if (block) {
    editor.view.dispatch(editor.state.tr.delete(block.start, block.start + block.node.nodeSize))
  }
}

/**
 * ⌘⇧H: the editor has no highlight mark, so it sets the "Light yellow" text background of the
 * toolbar's palette, which the toolbar then shows as active.
 */
export function toggleHighlight(editor: Editor) {
  const current = editor.getAttributes('textStyle').backgroundColor
  const chain = editor.chain().focus()
  return (current ? chain.unsetBackgroundColor() : chain.setBackgroundColor('#ffffcc')).run()
}
