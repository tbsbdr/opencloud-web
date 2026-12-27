import { Node, mergeAttributes } from '@tiptap/core'

export type CalloutVariant = 'info' | 'warning' | 'success'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    callout: { toggleCallout: (variant: CalloutVariant) => ReturnType }
  }
}

/** A highlighted box around blocks. */
export const Callout = Node.create<{ labels: Partial<Record<CalloutVariant, string>> }>({
  name: 'callout',
  addOptions() {
    return { labels: {} }
  },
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
  renderHTML({ node, HTMLAttributes }) {
    // color and icon tell the variant, the label does so for screen readers
    const label = this.options.labels[node.attrs.variant as CalloutVariant]
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-callout': '',
        class: 'oc-callout',
        role: 'note',
        ...(label && { 'aria-label': label })
      }),
      0
    ]
  },
  addCommands() {
    return {
      toggleCallout:
        (variant) =>
        ({ commands, editor }) => {
          if (editor.isActive(this.name, { variant })) {
            return commands.lift(this.name)
          }
          // a box of another variant changes its look instead of getting a box inside
          return editor.isActive(this.name)
            ? commands.updateAttributes(this.name, { variant })
            : commands.wrapIn(this.name, { variant })
        }
    }
  }
})
