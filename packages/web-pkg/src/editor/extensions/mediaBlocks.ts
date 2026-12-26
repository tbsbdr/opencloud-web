import { Node, mergeAttributes, type JSONContent } from '@tiptap/core'

/**
 * Cards and embeds for rich notes. Apps can enhance the file card with a node view (previews
 * need the app's authenticated client); this file only defines the stored shape and a plain card.
 */

/** The URL if it is a web address, else ''. Card attrs come from pasted HTML and Yjs peers, so `javascript:` and the like must never reach an href. */
export function safeUrl(url: unknown): string {
  try {
    const u = new URL(String(url))
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : ''
  } catch {
    return ''
  }
}

/** Only these players may be embedded, always sandboxed. */
export function embedSrc(url: string): string | null {
  try {
    const u = new URL(url)
    const host = u.hostname.replace(/^www\./, '')
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      const id = u.searchParams.get('v') || u.pathname.split('/embed/')[1]
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null
    }
    if (host === 'youtu.be') {
      return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(u.pathname.slice(1))}`
    }
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const id = u.pathname.split('/').filter(Boolean).pop()
      return id && /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : null
    }
    if (host === 'openstreetmap.org' && u.pathname.startsWith('/export/embed.html')) {
      return u.toString()
    }
  } catch {
    // not a URL
  }
  return null
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    linkCard: { insertLinkCard: (url: string) => ReturnType }
    embed: { insertEmbed: (url: string) => ReturnType }
  }
}

export const FileCard = Node.create({
  renderMarkdown: (node: JSONContent) =>
    `[${String(node.attrs?.name ?? '').replace(/[[\]]/g, '\\$&')}](${safeUrl(node.attrs?.href)})`,
  name: 'fileCard',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      fileId: { default: null },
      name: { default: '' },
      href: { default: '' },
      mimeType: { default: '' },
      size: { default: 0 },
      // 'card' or 'preview' (PDF, video, audio, image or thumbnail inline)
      display: { default: 'card' },
      // cells a spreadsheet preview shows, e.g. 'Sheet1!A1:D10'; apps decide how
      range: { default: '' }
    }
  },
  parseHTML() {
    return [
      {
        tag: 'div[data-file-card]',
        getAttrs: (el) => {
          try {
            const attrs = JSON.parse(el.getAttribute('data-file-card') || '{}')
            return { ...attrs, href: safeUrl(attrs.href) }
          } catch {
            return false
          }
        }
      }
    ]
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        class: 'oc-file-card',
        'data-file-card': JSON.stringify(node.attrs)
      }),
      ['a', { href: safeUrl(node.attrs.href), target: '_blank', rel: 'noopener' }, node.attrs.name]
    ]
  }
})

export const LinkCard = Node.create({
  renderMarkdown: (node: JSONContent) => `<${safeUrl(node.attrs?.url)}>`,
  name: 'linkCard',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return { url: { default: '' } }
  },
  parseHTML() {
    return [
      {
        tag: 'div[data-link-card]',
        getAttrs: (el) => ({ url: safeUrl(el.getAttribute('data-link-card')) })
      }
    ]
  },
  renderHTML({ node, HTMLAttributes }) {
    let host = ''
    try {
      host = new URL(node.attrs.url).hostname
    } catch {
      // keep empty
    }
    return [
      'div',
      mergeAttributes(HTMLAttributes, { class: 'oc-link-card', 'data-link-card': node.attrs.url }),
      [
        'a',
        { href: safeUrl(node.attrs.url), target: '_blank', rel: 'noopener noreferrer' },
        ['strong', {}, host],
        ['span', {}, node.attrs.url]
      ]
    ]
  },
  addCommands() {
    return {
      insertLinkCard:
        (url) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { url } })
    }
  }
})

export const Embed = Node.create({
  renderMarkdown: (node: JSONContent) => `<${safeUrl(node.attrs?.url)}>`,
  name: 'embed',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return { url: { default: '' } }
  },
  parseHTML() {
    return [
      {
        tag: 'div[data-embed]',
        getAttrs: (el) => ({ url: safeUrl(el.getAttribute('data-embed')) })
      }
    ]
  },
  renderHTML({ node, HTMLAttributes }) {
    const src = embedSrc(node.attrs.url)
    const frame = src
      ? [
          'iframe',
          {
            src,
            title: node.attrs.url,
            loading: 'lazy',
            sandbox: 'allow-scripts allow-same-origin allow-presentation allow-popups',
            allow: 'fullscreen; picture-in-picture',
            referrerpolicy: 'strict-origin-when-cross-origin'
          }
        ]
      : [
          'a',
          { href: safeUrl(node.attrs.url), target: '_blank', rel: 'noopener noreferrer' },
          node.attrs.url
        ]
    return [
      'div',
      mergeAttributes(HTMLAttributes, { class: 'oc-embed', 'data-embed': node.attrs.url }),
      frame
    ]
  },
  addCommands() {
    return {
      insertEmbed:
        (url) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { url } })
    }
  }
})

export const MediaBlocks = [FileCard, LinkCard, Embed]
