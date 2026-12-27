import { ref } from 'vue'
import { generateJSON, type JSONContent } from '@tiptap/core'
import type { TextEditorLinkPanelRequest } from '../types'
import { createMarkdownConverter } from '../markdownConverter'
import { useContentStrategy } from './useContentStrategy'

/**
 * Turns other formats into the content of a note, without an editor. What a note can't hold gets
 * lost, its text stays.
 */
export function useNoteConverter() {
  const { resolveStrategy } = useContentStrategy()
  const strategy = resolveStrategy('tiptap-json', {
    sourceMode: ref(false),
    linkPanel: ref<TextEditorLinkPanelRequest | null>(null),
    editorZoom: ref(1)
  })

  function htmlToNote(html: string): JSONContent {
    return generateJSON(html, strategy.extensions())
  }
  let converter: ReturnType<typeof createMarkdownConverter> | null = null
  function markdownToNote(markdown: string): JSONContent {
    converter ??= createMarkdownConverter(strategy.extensions())
    return converter.fromMarkdown(markdown)
  }

  return { htmlToNote, markdownToNote }
}
