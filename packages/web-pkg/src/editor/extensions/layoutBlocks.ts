import { Mark, Node, mergeAttributes, type JSONContent } from '@tiptap/core'
import { TextSelection } from '@tiptap/pm/state'

/**
 * Layout blocks for rich notes: callout boxes, collapsible sections and columns.
 * Only part of the tiptap-json schema; Markdown has no notation for them.
 */

/** After inserting `name`, put the cursor into its first text block (insertContent leaves it at the end). */
function selectStartOf(name: string) {
  return ({ tr }: { tr: import('@tiptap/pm/state').Transaction }) => {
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

export type CalloutVariant = 'info' | 'warning' | 'success'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    callout: { setCallout: (variant: CalloutVariant) => ReturnType }
    details: { insertDetails: () => ReturnType }
    columns: { insertColumns: (count: number) => ReturnType }
  }
}

type MarkdownHelpers = { renderChildren: (nodes: JSONContent[], separator?: string) => string }

/** Markdown has no boxes, sections or columns: their blocks are written one after another. */
function blocksToMarkdown(node: JSONContent, h: MarkdownHelpers) {
  return h.renderChildren(node.content ?? [], '\n\n')
}

export const Callout = Node.create({
  // a callout becomes a quote, the closest Markdown has
  renderMarkdown: (node: JSONContent, h: MarkdownHelpers) =>
    blocksToMarkdown(node, h)
      .split('\n')
      .map((line) => (line ? `> ${line}` : '>'))
      .join('\n'),
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes() {
    return {
      variant: {
        default: 'info',
        parseHTML: (el) => el.getAttribute('data-variant') || 'info',
        renderHTML: (attrs) => ({ 'data-variant': attrs.variant })
      }
    }
  },
  parseHTML() {
    return [{ tag: 'div[data-callout]' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-callout': '', class: 'oc-callout' }), 0]
  },
  addCommands() {
    return {
      setCallout:
        (variant) =>
        ({ commands }) =>
          commands.wrapIn(this.name, { variant })
    }
  }
})

export const DetailsSummary = Node.create({
  renderMarkdown: (node: JSONContent, h: MarkdownHelpers) =>
    `**${h.renderChildren(node.content ?? [])}**`,
  name: 'detailsSummary',
  content: 'inline*',
  defining: true,
  parseHTML() {
    return [{ tag: 'div.oc-details-summary' }, { tag: 'summary' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { class: 'oc-details-summary' }), 0]
  },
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
  renderMarkdown: blocksToMarkdown,
  name: 'detailsContent',
  content: 'block+',
  defining: true,
  parseHTML() {
    return [{ tag: 'div.oc-details-content' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { class: 'oc-details-content' }), 0]
  }
})

export const Details = Node.create<{ toggleLabel: string }>({
  renderMarkdown: blocksToMarkdown,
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
      return { dom, contentDOM, ignoreMutation: (m) => m.target === dom || m.target === toggle }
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

export const Column = Node.create({
  renderMarkdown: blocksToMarkdown,
  name: 'column',
  content: 'block+',
  isolating: true,
  parseHTML() {
    return [{ tag: 'div.oc-column' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { class: 'oc-column' }), 0]
  }
})

export const Columns = Node.create({
  renderMarkdown: blocksToMarkdown,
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

/**
 * Anchors a comment thread to a text range. The thread itself is stored by the app (outside the
 * document), the mark only carries its id. Overlapping comments are allowed.
 */
export const CommentMark = Mark.create({
  name: 'comment',
  inclusive: false,
  excludes: '',
  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-comment-id'),
        renderHTML: (attrs) => ({ 'data-comment-id': attrs.id })
      }
    }
  },
  parseHTML() {
    return [{ tag: 'span[data-comment-id]' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { class: 'oc-comment' }), 0]
  }
})

export const LayoutBlocks = [
  Callout,
  DetailsSummary,
  DetailsContent,
  Details,
  Column,
  Columns,
  CommentMark
]
