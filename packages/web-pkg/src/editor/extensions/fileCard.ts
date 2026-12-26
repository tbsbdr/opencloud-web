import { mergeAttributes, Node } from '@tiptap/core'
import type { NodeType, ResolvedPos } from '@tiptap/pm/model'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import type { Resource } from '@opencloud-eu/web-client'
import FileCardComponent from '../components/FileCardComponent.vue'
import { setCursorBehind } from '../helpers/cursor'
import { getWebUrl, renderLinkAsMarkdown } from './linkCard'

type CardFile = Pick<Resource, 'fileId' | 'name' | 'privateLink' | 'mimeType'>

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    fileCard: {
      /** Puts cards behind the block at the position or the cursor, an empty line gets replaced. */
      insertFileCards: (files: CardFile[], position?: number) => ReturnType
    }
  }
}

const previewTypes = /^(application\/pdf|(audio|image|video)\/.+)$/

function getAttributes({ fileId, name, privateLink, mimeType }: CardFile) {
  return {
    fileId,
    name,
    href: privateLink ?? '',
    mimeType: mimeType ?? '',
    display: previewTypes.test(mimeType) ? 'preview' : 'card'
  }
}

/** The closest range that can become a card without taking a text apart. */
function getInsertRange($position: ResolvedPos, type: NodeType) {
  for (let depth = $position.depth; depth > 0; depth--) {
    const parent = $position.node(depth - 1)
    const [start, end] = [$position.index(depth - 1), $position.indexAfter(depth - 1)]
    const isEmptyLine = $position.node(depth).isTextblock && !$position.node(depth).content.size
    if (isEmptyLine && parent.canReplaceWith(start, end, type)) {
      return { from: $position.before(depth), to: $position.after(depth) }
    }
    if (parent.canReplaceWith(end, end, type)) {
      return { from: $position.after(depth), to: $position.after(depth) }
    }
  }
  return { from: $position.pos, to: $position.pos }
}

function parseAttributes(el: HTMLElement) {
  try {
    const attrs = JSON.parse(el.getAttribute('data-file-card'))
    return { ...attrs, href: getWebUrl(attrs.href) }
  } catch {
    return false
  }
}

/** A file of the cloud. The note only refers to it, whoever may not see the file only gets its name. */
export const FileCard = Node.create({
  name: 'fileCard',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      fileId: { default: null, rendered: false },
      name: { default: '', rendered: false },
      href: { default: '', rendered: false },
      mimeType: { default: '', rendered: false },
      // or 'preview' to show the content below the name
      display: { default: 'card', rendered: false },
      // the cells to show of an Excel file, e.g. `Sheet1!A1:D10`
      range: { default: '', rendered: false }
    }
  },
  parseHTML() {
    return [{ tag: 'div[data-file-card]', getAttrs: parseAttributes }]
  },
  renderHTML({ node, HTMLAttributes }) {
    const href = getWebUrl(node.attrs.href)
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-file-card': JSON.stringify({ ...node.attrs, href })
      }),
      ['a', { ...(href && { href }) }, node.attrs.name]
    ]
  },
  renderMarkdown: ({ attrs }) =>
    renderLinkAsMarkdown({ attrs: { url: attrs?.href, title: attrs?.name } }),
  renderText: ({ node }) => node.attrs.name,
  addNodeView() {
    return VueNodeViewRenderer(FileCardComponent)
  },
  addCommands() {
    return {
      insertFileCards:
        (files, position) =>
        ({ tr, state, dispatch }) => {
          const { from, to } = getInsertRange(
            position === undefined ? tr.selection.$to : tr.doc.resolve(position),
            this.type
          )
          if (dispatch) {
            const cards = files.map((file) => this.type.create(getAttributes(file)))
            tr.replaceWith(from, to, cards)
            setCursorBehind(tr, state, from + cards.length)
          }
          return true
        }
    }
  }
})
