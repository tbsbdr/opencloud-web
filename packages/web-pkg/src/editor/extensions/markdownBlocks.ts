import type { JSONContent } from '@tiptap/core'

export type MarkdownHelpers = {
  renderChildren: (nodes: JSONContent[], separator?: string) => string
}

/** For blocks around blocks that Markdown has no notation for: writes them one after another. */
export function renderBlocksAsMarkdown(node: JSONContent, helpers: MarkdownHelpers) {
  return helpers.renderChildren(node.content ?? [], '\n\n')
}
