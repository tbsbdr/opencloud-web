import { ref } from 'vue'
import { generateJSON } from '@tiptap/core'
import { type TextEditorLinkPanelRequest, useContentStrategy } from '@opencloud-eu/web-pkg/editor'
import { downscaledDataUrl } from './images'

// Word's built-in styles that have a page equivalent; headings 1-6, lists, tables, bold and
// italic are mapped by mammoth itself
const STYLE_MAP = [
  "p[style-name='Title'] => h1:fresh",
  "p[style-name='Subtitle'] => h2:fresh",
  "p[style-name='Quote'] => blockquote > p:fresh",
  "p[style-name='Intense Quote'] => blockquote > p:fresh",
  'u => u',
  'strike => s'
]

/**
 * Word document to HTML. mammoth keeps the structure (headings, lists, tables, links, images)
 * and drops the look (fonts, colors, spacing), which is what a page wants.
 * Loaded on demand: it is only needed while importing.
 */
export async function docxToHtml(data: ArrayBuffer, embedImage = downscaledDataUrl) {
  const { default: mammoth } = await import('mammoth')
  const { value } = await mammoth.convertToHtml(
    // the browser build reads `arrayBuffer`, the Node build (unit tests) `buffer`
    { arrayBuffer: data, buffer: data } as { arrayBuffer: ArrayBuffer },
    {
      styleMap: STYLE_MAP,
      convertImage: mammoth.images.imgElement(async (image) => {
        const blob = new Blob([await image.readAsArrayBuffer()], { type: image.contentType })
        try {
          return { src: await embedImage(blob) }
        } catch {
          // formats the browser can't draw (EMF, WMF) stay as they are
          return { src: `data:${image.contentType};base64,${await image.readAsBase64String()}` }
        }
      })
    }
  )
  return value
}

type Doc = { type: string; content?: Doc[]; attrs?: Record<string, unknown>; text?: string }

function textOf(node: Doc): string {
  return node.text ?? (node.content || []).map(textOf).join('')
}

/** A leading main heading is the document's title: it becomes the page title instead. */
export function splitTitle(doc: Doc) {
  const [first, ...rest] = doc.content || []
  if (first?.type !== 'heading' || first.attrs?.level !== 1 || !textOf(first).trim()) {
    return { title: '', doc }
  }
  return { title: textOf(first).trim(), doc: { ...doc, content: rest } }
}

/** Turns a Word document into the title and content (tiptap JSON) of a page. Call from setup. */
export function useDocxImport() {
  const { resolveStrategy } = useContentStrategy()
  // only the schema is needed, not a live editor; built on first import, not on every mount
  const strategy = resolveStrategy('tiptap-json', {
    sourceMode: ref(false),
    linkPanel: ref<TextEditorLinkPanelRequest | null>(null),
    editorZoom: ref(1)
  })

  async function docxToPage(file: File) {
    const html = await docxToHtml(await file.arrayBuffer())
    const { title, doc } = splitTitle(generateJSON(html, strategy.extensions()) as Doc)
    return { title: title || file.name.replace(/\.docx$/i, ''), content: JSON.stringify(doc) }
  }
  return { docxToPage }
}
