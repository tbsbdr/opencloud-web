import { Extension } from '@tiptap/core'
import type { EditorState } from '@tiptap/pm/state'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    blockCommands: {
      /** Swap the selected blocks with the one before or after. */
      moveBlock: (direction: 'up' | 'down') => ReturnType
      /** Insert a copy of the selected blocks below. */
      duplicateBlock: () => ReturnType
      /** Remove the selected blocks. */
      deleteBlock: () => ReturnType
    }
  }
}

/** The blocks on the top level of the document that hold the cursor or the selection. */
function getBlocks({ doc, selection: { $from, $to } }: EditorState) {
  const first = $from.index(0)
  // a selected element ends in front of the next one
  const endsBetweenBlocks = $to.depth === 0 && $to.pos > $from.pos
  const last = $to.index(0) - (endsBetweenBlocks ? 1 : 0)
  if (first >= doc.childCount) {
    return null
  }
  return {
    start: $from.posAtIndex(first, 0),
    end: $to.posAtIndex(last + 1, 0),
    before: doc.maybeChild(first - 1),
    after: doc.maybeChild(last + 1),
    // it only exists once, at the top of the document
    isPinned: doc.child(first).type.name === 'frontmatter'
  }
}

/** Commands and shortcuts for whole blocks, to rearrange a text without the mouse. */
export const BlockCommands = Extension.create({
  name: 'blockCommands',

  addCommands() {
    return {
      moveBlock:
        (direction) =>
        ({ state, tr, dispatch }) => {
          const blocks = getBlocks(state)
          const neighbour = direction === 'up' ? blocks?.before : blocks?.after
          if (!neighbour || blocks.isPinned || neighbour.type.name === 'frontmatter') {
            return false
          }
          if (dispatch) {
            // the neighbour moves, so the cursors in the blocks stay where they are
            const { start, end } = blocks
            const size = neighbour.nodeSize
            if (direction === 'up') {
              tr.delete(start - size, start).insert(end - size, neighbour)
            } else {
              tr.delete(end, end + size).insert(start, neighbour)
            }
            tr.scrollIntoView()
          }
          return true
        },
      duplicateBlock:
        () =>
        ({ state, tr, dispatch }) => {
          const blocks = getBlocks(state)
          if (!blocks || blocks.isPinned) {
            return false
          }
          if (dispatch) {
            tr.insert(blocks.end, state.doc.slice(blocks.start, blocks.end).content)
          }
          return true
        },
      deleteBlock:
        () =>
        ({ state, tr, dispatch }) => {
          const blocks = getBlocks(state)
          if (!blocks) {
            return false
          }
          if (dispatch) {
            tr.delete(blocks.start, blocks.end)
            if (!tr.doc.childCount) {
              tr.insert(0, state.schema.nodes.paragraph.create())
            }
          }
          return true
        }
    }
  },

  addKeyboardShortcuts() {
    // handled at the first and last block too, the browser would change the selection instead
    const move = (direction: 'up' | 'down') => () => {
      this.editor.commands.moveBlock(direction)
      return true
    }
    return {
      'Alt-Shift-ArrowUp': move('up'),
      'Alt-Shift-ArrowDown': move('down'),
      'Mod-d': () => {
        this.editor.commands.duplicateBlock()
        return true
      }
    }
  }
})
