import escape from 'lodash-es/escape'
import { toDataUrl } from './images'

// the styles of Word that mammoth doesn't know itself
const styleMap = [
  "p[style-name='Title'] => h1:fresh",
  "p[style-name='Subtitle'] => h2:fresh",
  "p[style-name='Quote'] => blockquote > p:fresh",
  "p[style-name='Intense Quote'] => blockquote > p:fresh",
  "p[style-name='Code'] => pre:separator('\\n')",
  'u => u',
  'strike => s'
]

/** Keeps the structure of a Word document. The look gets lost, a page has its own. */
export async function docxToHtml(
  data: ArrayBuffer,
  { missingNote, embedImage = toDataUrl }: { missingNote: string; embedImage?: typeof toDataUrl }
) {
  const { default: mammoth } = await import('mammoth')
  const { value } = await mammoth.convertToHtml(
    // the browser takes an `arrayBuffer`, Node (in the tests) a `buffer`
    { arrayBuffer: data, buffer: data } as { arrayBuffer: ArrayBuffer },
    {
      styleMap,
      convertImage: mammoth.images.imgElement(async (image) => {
        try {
          const content = await image.readAsArrayBuffer()
          return { src: await embedImage(new Blob([content], { type: image.contentType })) }
        } catch (error) {
          // no browser can draw the formats of old Office versions
          console.error(error)
          return { src: '' }
        }
      })
    }
  )
  return value.replace(/<img [^>]*src=""[^>]*>/g, `<em>${escape(missingNote)}</em>`)
}
