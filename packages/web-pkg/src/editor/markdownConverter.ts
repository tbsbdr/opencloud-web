import type { Extensions, JSONContent } from '@tiptap/core'
import { MarkdownManager } from '@tiptap/markdown'
import { Marked } from 'marked'
import type { marked as markedDefault } from 'marked'
import { withMinimalTextEscaping } from './extensions/markdownTextEscaping'

/**
 * Markdown to and from a document of the given schema, without an editor. Nodes Markdown can't
 * express write their closest equivalent (see their `renderMarkdown`).
 */
export function createMarkdownConverter(extensions: Extensions) {
  // an own marked instance: managers register tokenizers on it and never remove them
  const marked = new Marked() as unknown as typeof markedDefault
  const manager = withMinimalTextEscaping(new MarkdownManager({ marked, extensions }))
  return {
    toMarkdown: (doc: JSONContent): string => manager.serialize(doc),
    fromMarkdown: (markdown: string): JSONContent => manager.parse(markdown)
  }
}
