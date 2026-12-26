import { mergeAttributes, Node } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import EmbedComponent from '../components/EmbedComponent.vue'
import { replaceLinkWithBlock } from '../helpers/link'
import { getLinkBlockAttributes, getWebUrl, renderLinkAsMarkdown } from './linkCard'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    embed: {
      /** Shows the video or map behind the link at the cursor. */
      turnLinkIntoEmbed: () => ReturnType
    }
  }
}

/** A video or map of another website, see `getEmbed`. */
export const Embed = Node.create({
  name: 'embed',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return getLinkBlockAttributes()
  },
  parseHTML() {
    return [{ tag: 'div[data-embed]' }]
  },
  // whoever gets a copy decides on their own what to load
  renderHTML({ node, HTMLAttributes }) {
    const url = getWebUrl(node.attrs.url)
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-embed': '' }),
      ['a', { ...(url && { href: url }) }, node.attrs.title || url]
    ]
  },
  renderMarkdown: renderLinkAsMarkdown,
  renderText: ({ node }) => node.attrs.url,
  addNodeView() {
    return VueNodeViewRenderer(EmbedComponent)
  },
  addCommands() {
    return {
      turnLinkIntoEmbed: () => (props) => replaceLinkWithBlock(props, this.type)
    }
  }
})
