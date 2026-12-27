import { type JSONContent, Node, mergeAttributes } from '@tiptap/core'
import { type MarkdownHelpers, renderBlocksAsMarkdown } from './markdownBlocks'
import { selectStartOf } from './selectStartOf'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    details: { insertDetails: () => ReturnType }
  }
}

export const DetailsSummary = Node.create({
  name: 'detailsSummary',
  content: 'inline*',
  defining: true,
  parseHTML() {
    return [{ tag: 'div.oc-details-summary' }, { tag: 'summary' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { class: 'oc-details-summary' }), 0]
  },
  renderMarkdown: (node: JSONContent, helpers: MarkdownHelpers) =>
    `**${helpers.renderChildren(node.content ?? [])}**`,
  addKeyboardShortcuts() {
    return {
      // Enter in the summary jumps into the section instead of splitting the title
      Enter: ({ editor }) => {
        const { $from } = editor.state.selection
        if ($from.parent.type.name !== this.name) {
          return false
        }
        return editor.commands.setTextSelection($from.after() + 2)
      }
    }
  }
})

export const DetailsContent = Node.create({
  name: 'detailsContent',
  content: 'block+',
  defining: true,
  parseHTML() {
    return [{ tag: 'div.oc-details-content' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { class: 'oc-details-content' }), 0]
  },
  renderMarkdown: renderBlocksAsMarkdown
})

/** A section with a title that folds its content away. */
export const Details = Node.create<{ toggleLabel: string }>({
  name: 'details',
  addOptions() {
    return { toggleLabel: 'Toggle section' }
  },
  group: 'block',
  content: 'detailsSummary detailsContent',
  defining: true,
  isolating: true,
  parseHTML() {
    return [{ tag: 'div.oc-details' }, { tag: 'details' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { class: 'oc-details' }), 0]
  },
  renderMarkdown: renderBlocksAsMarkdown,
  // open/closed is a per-reader view state, so it lives in the DOM and is not shared via the document
  addNodeView() {
    const { toggleLabel } = this.options
    return () => {
      const dom = document.createElement('div')
      dom.className = 'oc-details'
      dom.dataset.open = 'true'
      const toggle = document.createElement('button')
      toggle.type = 'button'
      toggle.className = 'oc-details-toggle'
      toggle.contentEditable = 'false'
      toggle.setAttribute('aria-expanded', 'true')
      toggle.setAttribute('aria-label', toggleLabel)
      toggle.addEventListener('mousedown', (e) => e.preventDefault())
      toggle.addEventListener('click', () => {
        const open = dom.dataset.open !== 'true'
        dom.dataset.open = String(open)
        toggle.setAttribute('aria-expanded', String(open))
      })
      const contentDOM = document.createElement('div')
      contentDOM.className = 'oc-details-body'
      dom.append(toggle, contentDOM)
      return {
        dom,
        contentDOM,
        // the editor would take Enter on the button as a new line in the text
        stopEvent: (e) => e.target === toggle,
        ignoreMutation: (m) => m.target === dom || m.target === toggle
      }
    }
  },
  addCommands() {
    return {
      insertDetails:
        () =>
        ({ chain }) =>
          chain()
            .insertContent({
              type: this.name,
              content: [
                { type: 'detailsSummary' },
                { type: 'detailsContent', content: [{ type: 'paragraph' }] }
              ]
            })
            .command(selectStartOf(this.name))
            .run()
    }
  }
})
