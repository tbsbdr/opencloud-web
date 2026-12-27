import { useGettext } from 'vue3-gettext'
import { useNoteConverter } from '@opencloud-eu/web-pkg/editor'
import type { NoteContent } from '../helpers/noteContent'
import { getSafeFileName } from '../helpers/pages'

// a file name can't be much longer
const maxTitleLength = 100

function getText({ type, text, content }: NoteContent): string {
  if (type === 'hardBreak') {
    return ' '
  }
  return text ?? (content ?? []).map(getText).join('')
}

// links to a section need an id that is stored, the editor only adds it to what it shows
function addHeadingIds(node: NoteContent): NoteContent {
  const id = crypto.randomUUID()
  return {
    ...node,
    ...(node.type === 'heading' && { attrs: { ...node.attrs, id, 'data-toc-id': id } }),
    ...(node.content && { content: node.content.map(addHeadingIds) })
  }
}

/** Turns documents of other formats into pages. */
export function usePageConversion() {
  const { $gettext, current: locale } = useGettext()
  const { htmlToNote, markdownToNote } = useNoteConverter()

  async function toNote(extension: string, data: ArrayBuffer) {
    switch (extension) {
      case 'docx': {
        const { docxToHtml } = await import('../helpers/import/docxToHtml')
        return htmlToNote(
          await docxToHtml(data, { missingNote: $gettext('An image is only in the original.') })
        )
      }
      case 'xlsx': {
        const { xlsxToHtml } = await import('../helpers/import/xlsxToHtml')
        const cutNote = $gettext(
          'This sheet is too big for a page, the rest is only in the original.'
        )
        return htmlToNote(await xlsxToHtml(data, { locale, cutNote }))
      }
      case 'pptx': {
        const { pptxToHtml } = await import('../helpers/import/pptxToHtml')
        return htmlToNote(
          await pptxToHtml(data, {
            slideTitle: (number) => $gettext('Slide %{number}', { number: number.toString() }),
            missingNote: $gettext('A chart or drawing is only in the original.')
          })
        )
      }
      case 'md':
      case 'markdown':
        return markdownToNote(new TextDecoder().decode(data))
      default:
        throw new Error(`No page can be made of ${extension}`)
    }
  }

  /** Resolves the content of a note and its title, which is the main heading or the file name. */
  async function convertToPage(fileName: string, data: ArrayBuffer) {
    const extension = fileName.split('.').pop()
    const note = (await toNote(extension.toLowerCase(), data)) as NoteContent
    const [first, ...content] = note.content ?? []
    const heading =
      first?.type === 'heading' && first.attrs?.level === 1 ? getText(first).trim() : ''
    const title = getSafeFileName(heading.slice(0, maxTitleLength))
    return {
      title: title || fileName.slice(0, -extension.length - 1),
      // the title is above the text anyway, unless it is not all of the heading
      content: JSON.stringify(
        addHeadingIds(heading && title === heading ? { ...note, content } : note)
      )
    }
  }

  return { convertToPage }
}
