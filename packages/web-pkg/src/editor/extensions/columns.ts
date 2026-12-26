import { Node, mergeAttributes } from '@tiptap/core'
import { renderBlocksAsMarkdown } from './markdownBlocks'
import { selectStartOf } from './selectStartOf'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    columns: { insertColumns: (count: number) => ReturnType }
  }
}

export const Column = Node.create({
  name: 'column',
  content: 'block+',
  isolating: true,
  parseHTML() {
    return [{ tag: 'div.oc-column' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { class: 'oc-column' }), 0]
  },
  renderMarkdown: renderBlocksAsMarkdown
})

/** Blocks side by side, below each other where there is no space. */
export const Columns = Node.create({
  name: 'columns',
  group: 'block',
  content: 'column{2,4}',
  defining: true,
  isolating: true,
  parseHTML() {
    return [{ tag: 'div.oc-columns' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { class: 'oc-columns' }), 0]
  },
  renderMarkdown: renderBlocksAsMarkdown,
  addCommands() {
    return {
      insertColumns:
        (count) =>
        ({ chain }) =>
          chain()
            .insertContent({
              type: this.name,
              content: Array.from({ length: count }, () => ({
                type: 'column',
                content: [{ type: 'paragraph' }]
              }))
            })
            .command(selectStartOf(this.name))
            .run()
    }
  }
})
