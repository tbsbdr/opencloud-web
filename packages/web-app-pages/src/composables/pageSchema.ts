import { ref } from 'vue'
import type { Extensions } from '@tiptap/core'
import { type TextEditorLinkPanelRequest, useContentStrategy } from '@opencloud-eu/web-pkg/editor'

/**
 * The extensions of a page (.ocnote) document, for converting without a live editor.
 * Call from setup; the extensions are built on first use, not on every mount.
 */
export function usePageSchema() {
  const { resolveStrategy } = useContentStrategy()
  const strategy = resolveStrategy('tiptap-json', {
    sourceMode: ref(false),
    linkPanel: ref<TextEditorLinkPanelRequest | null>(null),
    editorZoom: ref(1)
  })
  let extensions: Extensions | undefined
  return function pageExtensions(): Extensions {
    extensions ??= strategy.extensions()
    return extensions
  }
}
