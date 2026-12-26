import { bulletNumbering } from './docxPackage'
import {
  type DocxContext,
  inline,
  inlineChildren,
  inlineTags,
  skippedTags,
  textRuns
} from './inline'

// A4 with margins of 2 cm, in twentieths of a point
const textWidth = 9638

export interface Position {
  marks: string[]
  style?: string
  /** what precedes the text of the next paragraph of a list item */
  list?: { numberingId: number | null; level: number; isStarted: boolean }
}

export function paragraph(runs: string, { style, list }: Position, align = '') {
  let position = ''
  if (list) {
    position =
      list.numberingId && !list.isStarted
        ? `<w:numPr><w:ilvl w:val="${list.level}"/><w:numId w:val="${list.numberingId}"/></w:numPr>`
        : `<w:ind w:left="${(list.level + 1) * 420}"/>`
    list.isStarted = true
  }
  const alignment = { center: 'center', right: 'right', justify: 'both' }[align]
  const properties = [
    style && `<w:pStyle w:val="${style}"/>`,
    position,
    alignment && `<w:jc w:val="${alignment}"/>`
  ]
    .filter(Boolean)
    .join('')
  return `<w:p>${properties && `<w:pPr>${properties}</w:pPr>`}${runs}</w:p>`
}

function listXml(context: DocxContext, list: HTMLElement, position: Position) {
  const level = Math.min((position.list?.level ?? -1) + 1, 8)
  const isTasks = list.dataset.type === 'taskList'
  let numberingId: number | null = isTasks ? null : bulletNumbering
  if (list.tagName === 'OL') {
    numberingId = context.docx.addNumbering(level, Number(list.getAttribute('start')) || 1)
  }
  return Array.from(list.children)
    .map((item) => {
      const own = { ...position, list: { numberingId, level, isStarted: false } }
      const isDone = (item as HTMLElement).dataset.checked === 'true'
      return blocks(
        context,
        item,
        own,
        isTasks ? textRuns(isDone ? '☑ ' : '☐ ', position.marks) : ''
      )
    })
    .join('')
}

function tableXml(context: DocxContext, table: HTMLElement, position: Position) {
  // cells that reach into the rows below, by column
  const open = new Map<number, { rows: number; span: number }>()
  let columns = 1
  const rows = Array.from(table.querySelectorAll('tr'))
    .filter((row) => row.closest('table') === table)
    .map((row) => {
      let xml = ''
      let column = 0
      function cell(content: string, span: number, merge = '') {
        const properties = `${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${merge}`
        xml += `<w:tc><w:tcPr>${properties}</w:tcPr>${content}</w:tc>`
        column += span
      }
      function continueMerged() {
        let merged = open.get(column)
        while (merged) {
          if (--merged.rows < 1) {
            open.delete(column)
          }
          cell('<w:p/>', merged.span, '<w:vMerge/>')
          merged = open.get(column)
        }
      }
      for (const element of Array.from(row.children) as HTMLTableCellElement[]) {
        continueMerged()
        const isHead = element.tagName === 'TH'
        const content = blocks(context, element, {
          marks: isHead ? [...position.marks, '<w:b/>'] : position.marks
        })
        const span = element.colSpan || 1
        const isMerged = element.rowSpan > 1
        if (isMerged) {
          open.set(column, { rows: element.rowSpan - 1, span })
        }
        // a cell has to end with a paragraph
        cell(
          content && !content.endsWith('</w:tbl>') ? content : `${content}<w:p/>`,
          span,
          isMerged ? '<w:vMerge w:val="restart"/>' : ''
        )
      }
      continueMerged()
      columns = Math.max(columns, column)
      return xml && `<w:tr>${xml}</w:tr>`
    })
    .join('')
  if (!rows) {
    return ''
  }
  const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>`)
    .join('')
  const grid = `<w:gridCol w:w="${Math.floor(textWidth / columns)}"/>`.repeat(columns)
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${borders}</w:tblBorders></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${rows}</w:tbl>`
}

function block(context: DocxContext, element: HTMLElement, position: Position): string {
  const { tagName } = element
  const align = element.style.textAlign
  const heading = tagName.match(/^H([1-6])$/)
  if (heading) {
    const runs = inlineChildren(context, element, position.marks)
    return paragraph(runs, { ...position, style: `Heading${heading[1]}` }, align)
  }
  switch (tagName) {
    case 'P':
      return paragraph(inlineChildren(context, element, position.marks), position, align)
    case 'SUMMARY':
      return paragraph(inlineChildren(context, element, [...position.marks, '<w:b/>']), position)
    case 'DIV':
      return element.classList.contains('oc-details-summary')
        ? paragraph(inlineChildren(context, element, [...position.marks, '<w:b/>']), position)
        : blocks(context, element, position)
    case 'PRE':
      return paragraph(inlineChildren(context, element, position.marks, true), {
        ...position,
        style: 'Code'
      })
    case 'BLOCKQUOTE':
      return blocks(context, element, { ...position, style: 'Quote' })
    case 'UL':
    case 'OL':
      return listXml(context, element, position)
    case 'TABLE':
      return tableXml(context, element, position)
    case 'HR':
      return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="BFBFBF"/></w:pBdr></w:pPr></w:p>'
    case 'IFRAME':
    case 'VIDEO':
    case 'AUDIO':
      return paragraph(textRuns(element.getAttribute('src') ?? '', position.marks), position)
    default:
      return blocks(context, element, position)
  }
}

/** The content of an element, loose text between its blocks becomes a paragraph. */
export function blocks(
  context: DocxContext,
  parent: Element,
  position: Position,
  prefix = ''
): string {
  let xml = ''
  let loose = ''
  function flush() {
    if (/<w:(t|drawing)[ >]/.test(loose)) {
      xml += paragraph(loose, position)
    }
    loose = ''
  }
  for (const node of Array.from(parent.childNodes)) {
    const isElement = node instanceof HTMLElement
    if (!isElement || inlineTags.has(node.tagName)) {
      const isBlank = !isElement && !node.textContent.trim()
      loose += isBlank && !loose ? '' : inline(context, node, position.marks)
    } else if (!skippedTags.has(node.tagName)) {
      flush()
      xml += block(context, node, position)
    }
  }
  flush()
  // in front of the text of the first paragraph
  return prefix ? xml.replace(/<w:p>(<w:pPr>.*?<\/w:pPr>)?/, (start) => `${start}${prefix}`) : xml
}
