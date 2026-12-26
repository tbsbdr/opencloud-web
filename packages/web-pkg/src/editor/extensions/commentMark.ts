import { Mark, mergeAttributes } from '@tiptap/core'
import Code from '@tiptap/extension-code'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    comment: {
      /** Emphasizes the text of one comment, for the user only. */
      setActiveComment: (id: string | null) => ReturnType
    }
  }
}

export interface CommentAnchor {
  id: string
  from: number
  to: number
}

interface ActiveComment {
  id: string | null
  decorations: DecorationSet
}
const activeCommentKey = new PluginKey<ActiveComment>('activeComment')

/** Where the comments of a document are, in its order. One comment can have several parts. */
export function findCommentAnchors(doc: ProseMirrorNode): CommentAnchor[] {
  const anchors: CommentAnchor[] = []
  doc.descendants((node, pos) => {
    node.marks
      .filter(({ type }) => type.name === 'comment')
      .forEach(({ attrs }) => anchors.push({ id: attrs.id, from: pos, to: pos + node.nodeSize }))
  })
  return anchors
}

function getDecorations(doc: ProseMirrorNode, activeId: string | null) {
  if (!activeId) {
    return DecorationSet.empty
  }
  return DecorationSet.create(
    doc,
    findCommentAnchors(doc)
      .filter(({ id }) => id === activeId)
      .map(({ from, to }) => Decoration.inline(from, to, { class: 'oc-comment-active' }))
  )
}

/** Inline code, that has no other formatting but can have comments. */
export const CommentableCode = Code.extend({
  excludes: 'bold italic strike underline code link textStyle subscript superscript'
})

/**
 * The text a comment belongs to. The document only holds the id, whoever shows the comments
 * stores them. Several comments can share a text.
 */
export const CommentMark = Mark.create({
  name: 'comment',
  inclusive: false,
  excludes: '',

  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-comment-id'),
        renderHTML: ({ id }) => ({ 'data-comment-id': id })
      }
    }
  },
  parseHTML() {
    return [{ tag: 'span[data-comment-id]' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { class: 'oc-comment' }), 0]
  },

  addCommands() {
    return {
      setActiveComment:
        (id) =>
        ({ tr }) => {
          tr.setMeta(activeCommentKey, { id })
          return true
        }
    }
  },
  addProseMirrorPlugins() {
    return [
      new Plugin<ActiveComment>({
        key: activeCommentKey,
        state: {
          init: () => ({ id: null, decorations: DecorationSet.empty }),
          apply: (tr, active) => {
            const meta: { id: string | null } | undefined = tr.getMeta(activeCommentKey)
            if (!meta && !tr.docChanged) {
              return active
            }
            const { id } = meta ?? active
            return { id, decorations: getDecorations(tr.doc, id) }
          }
        },
        props: {
          decorations: (state) => activeCommentKey.getState(state).decorations
        }
      })
    ]
  }
})
