import { generateHTML, type JSONContent } from '@tiptap/core'
import { createMarkdownConverter } from '@opencloud-eu/web-pkg/editor'
import { type Doc, splitTitle } from './docxImport'
import { usePageSchema } from './pageSchema'

function escapeHtml(text: string) {
  return text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
}

const RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PKG_RELS = 'http://schemas.openxmlformats.org/package/2006/relationships'
/**
 * A Word document that carries the page as HTML (an "altChunk"); Word and LibreOffice turn it
 * into native paragraphs, headings, lists and tables when opening it.
 * shortcut: images that are data URLs may not come along, write real OOXML if that matters
 */
export async function htmlToDocx(title: string, html: string): Promise<Blob> {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Default Extension="html" ContentType="text/html"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '</Types>'
  )
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${PKG_RELS}">` +
      `<Relationship Id="rId1" Type="${RELS}/officeDocument" Target="word/document.xml"/></Relationships>`
  )
  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${PKG_RELS}">` +
      `<Relationship Id="page" Type="${RELS}/aFChunk" Target="page.html"/></Relationships>`
  )
  zip.file(
    'word/document.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${RELS}">` +
      '<w:body><w:altChunk r:id="page"/><w:sectPr/></w:body></w:document>'
  )
  zip.file(
    'word/page.html',
    `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head>` +
      `<body><h1>${escapeHtml(title)}</h1>${html}</body></html>`
  )
  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  })
}

/** Saves a blob through the browser's download. */
export function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: fileName })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url))
}

/** A page as Markdown or Word, and Markdown as a new page. Call from setup. */
export function usePageFormats() {
  const pageExtensions = usePageSchema()
  let converter: ReturnType<typeof createMarkdownConverter> | undefined
  function markdown() {
    converter ??= createMarkdownConverter(pageExtensions())
    return converter
  }

  function toMarkdown(title: string, doc: JSONContent) {
    return `# ${title}\n\n${markdown().toMarkdown(doc)}\n`
  }
  function toDocx(title: string, doc: JSONContent) {
    return htmlToDocx(title, generateHTML(doc, pageExtensions()))
  }
  /** A leading main heading becomes the page title, like in a Word import. */
  async function markdownToPage(file: File) {
    const { title, doc } = splitTitle(markdown().fromMarkdown(await file.text()) as Doc)
    return {
      title: title || file.name.replace(/\.(md|markdown)$/i, ''),
      content: JSON.stringify(doc)
    }
  }

  return { markdown, toMarkdown, toDocx, markdownToPage }
}
