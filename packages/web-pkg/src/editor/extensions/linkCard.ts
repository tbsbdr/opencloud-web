import { type JSONContent, Node, mergeAttributes } from '@tiptap/core'
import { replaceLinkWithBlock } from '../helpers/link'
import { normalizeLinkUrl } from './link'
import { formatMarkdownLinkTarget } from './markdownTextEscaping'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    linkCard: {
      /** Shows the link at the cursor as a card. */
      turnLinkIntoCard: () => ReturnType
    }
  }
}

/**
 * The address if it is one of a website, else an empty string. Notes come from other people, so
 * `javascript:` and the like must never end up in a link or frame.
 */
export function getWebUrl(value: unknown): string {
  const url = normalizeLinkUrl(String(value ?? '')) ?? ''
  return /^https?:/.test(url) ? url : ''
}

/** A link that stands for itself, the closest Markdown has to cards. */
export function renderLinkAsMarkdown({ attrs }: JSONContent): string {
  const url = getWebUrl(attrs?.url)
  const title = String(attrs?.title || url).replace(/[[\]\\]/g, '\\$&')
  return `[${title}](${formatMarkdownLinkTarget(url)})`
}

/** The attributes of blocks that show a website. */
export function getLinkBlockAttributes() {
  return {
    url: {
      default: '',
      parseHTML: (el: HTMLElement) => getWebUrl(el.getAttribute('data-url')),
      renderHTML: (attrs: Record<string, unknown>) => ({ 'data-url': getWebUrl(attrs.url) })
    },
    title: {
      default: '',
      parseHTML: (el: HTMLElement) => el.getAttribute('data-title') ?? '',
      renderHTML: (attrs: Record<string, unknown>) =>
        attrs.title ? { 'data-title': attrs.title } : {}
    }
  }
}

/** A link as a block of its own. */
export const LinkCard = Node.create({
  name: 'linkCard',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return getLinkBlockAttributes()
  },
  parseHTML() {
    return [{ tag: 'div[data-link-card]' }]
  },
  renderHTML({ node, HTMLAttributes }) {
    const url = getWebUrl(node.attrs.url)
    const host = url ? new URL(url).hostname.replace(/^www\./, '') : ''
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-link-card': '', class: 'oc-link-card' }),
      [
        'a',
        { ...(url && { href: url }), target: '_blank', rel: 'noopener noreferrer' },
        ['strong', {}, node.attrs.title || host],
        ['span', {}, url]
      ]
    ]
  },
  renderMarkdown: renderLinkAsMarkdown,
  renderText: ({ node }) => node.attrs.url,
  addCommands() {
    return {
      turnLinkIntoCard: () => (props) => replaceLinkWithBlock(props, this.type)
    }
  }
})
