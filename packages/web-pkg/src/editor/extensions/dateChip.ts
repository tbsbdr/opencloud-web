import { type JSONContent, Node, mergeAttributes } from '@tiptap/core'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    dateChip: { insertDate: (date?: string) => ReturnType }
  }
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** Today as yyyy-mm-dd in local time (toISOString would give the UTC day). */
export function today(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** A stored yyyy-mm-dd as readers see it, in their language. */
export function formatChipDate(value: string, locale?: string): string {
  if (!ISO_DATE.test(value)) {
    return ''
  }
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(locale, { dateStyle: 'medium' })
}

/**
 * An inline date, stored as yyyy-mm-dd so every reader sees it in their own format. While
 * editing, the chip is the browser's date input: keyboard and screen reader support come with it.
 */
export const DateChip = Node.create<{ label: string }>({
  name: 'date',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addOptions() {
    return { label: 'Date' }
  },
  addAttributes() {
    return {
      date: {
        default: '',
        parseHTML: (el) => {
          const value = el.getAttribute('datetime') || ''
          return ISO_DATE.test(value) ? value : ''
        },
        renderHTML: (attrs) => ({ datetime: attrs.date })
      }
    }
  },
  parseHTML() {
    return [{ tag: 'time.oc-date' }]
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      'time',
      mergeAttributes(HTMLAttributes, { class: 'oc-date' }),
      formatChipDate(node.attrs.date)
    ]
  },
  renderMarkdown: (node: JSONContent) => String(node.attrs?.date ?? ''),
  renderText({ node }) {
    return node.attrs.date
  },
  addCommands() {
    return {
      insertDate:
        (date = today()) =>
        ({ commands }) =>
          commands.insertContent([
            { type: this.name, attrs: { date } },
            { type: 'text', text: ' ' }
          ])
    }
  },
  addNodeView() {
    const { label } = this.options
    return ({ node, editor, getPos }) => {
      if (!editor.isEditable) {
        const dom = document.createElement('time')
        dom.className = 'oc-date'
        dom.dateTime = node.attrs.date
        dom.textContent = formatChipDate(node.attrs.date)
        return { dom }
      }
      const dom = document.createElement('span')
      dom.className = 'oc-date'
      dom.contentEditable = 'false'
      const input = Object.assign(document.createElement('input'), {
        type: 'date',
        value: node.attrs.date
      })
      input.setAttribute('aria-label', label)
      input.addEventListener('change', () => {
        const pos = getPos()
        if (pos !== undefined && ISO_DATE.test(input.value)) {
          editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { date: input.value }))
        }
      })
      dom.append(input)
      return {
        dom,
        update(next) {
          if (next.type.name !== 'date') {
            return false
          }
          input.value = next.attrs.date
          return true
        },
        stopEvent: (e) => e.target === input,
        ignoreMutation: () => true
      }
    }
  }
})
