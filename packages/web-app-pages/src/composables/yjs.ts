import { ref, unref } from 'vue'
import { contentTypeFor } from './pageTree'
import type { YjsAdapter, YjsAdapterContext } from '@opencloud-eu/web-pkg'
import {
  makeTiptapYjsAdapter,
  useContentStrategy,
  type TextEditorState
} from '@opencloud-eu/web-pkg/editor'

/** Same Y.Doc bridge the Notes app uses for `.ocnote`, so both apps can share a room. */
export function makePagesYjsAdapter({ resource }: YjsAdapterContext): YjsAdapter {
  const { resolveStrategy } = useContentStrategy()
  const state: TextEditorState = {
    sourceMode: ref(false),
    linkPanel: ref<TextEditorState['linkPanel']['value']>(null),
    editorZoom: ref(100),
    currentResource: resource
  }
  const strategies = {
    'tiptap-json': resolveStrategy('tiptap-json', state),
    markdown: resolveStrategy('markdown', state)
  }
  return makeTiptapYjsAdapter(() => strategies[contentTypeFor(unref(resource)?.name || '')])
}
