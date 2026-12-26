import type { DocxPackage } from './docxPackage'
import { escapeXml } from './xml'

/** What the content needs while it gets written. */
export interface DocxContext {
  docx: DocxPackage
  images: Map<Element, string>
}

export const inlineTags = new Set(
  'A ABBR B BR CODE DEL EM I IMG INPUT INS LABEL MARK S SMALL SPAN STRIKE STRONG SUB SUP TIME U'.split(
    ' '
  )
)
export const skippedTags = new Set(['BUTTON', 'COLGROUP', 'INPUT', 'SCRIPT', 'STYLE'])
const markProperties: Record<string, string> = {
  STRONG: '<w:b/>',
  B: '<w:b/>',
  EM: '<w:i/>',
  I: '<w:i/>',
  U: '<w:u w:val="single"/>',
  S: '<w:strike/>',
  DEL: '<w:strike/>',
  STRIKE: '<w:strike/>',
  SUB: '<w:vertAlign w:val="subscript"/>',
  SUP: '<w:vertAlign w:val="superscript"/>',
  CODE: '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>'
}
// the order the format asks for
const propertyOrder = ['rStyle', 'rFonts', 'b', 'i', 'strike', 'color', 'u', 'shd', 'vertAlign']

const linkMark = '<w:rStyle w:val="Hyperlink"/>'

function hexColor(color: string) {
  const rgb = color.match(/^rgba?\((\d+), (\d+), (\d+)/)
  return rgb
    ? rgb
        .slice(1)
        .map((n) => Number(n).toString(16).padStart(2, '0'))
        .join('')
    : color.match(/^#([0-9a-f]{6})$/i)?.[1]
}

function run(content: string, marks: string[]) {
  const rank = (mark: string) => propertyOrder.indexOf(mark.match(/^<w:(\w+)/)[1])
  const properties = [...new Set(marks)].sort((a, b) => rank(a) - rank(b)).join('')
  return `<w:r>${properties && `<w:rPr>${properties}</w:rPr>`}${content}</w:r>`
}
export function textRuns(text: string, marks: string[] = [], isPreformatted = false) {
  const lines = isPreformatted ? text.replace(/\n$/, '').split('\n') : [text.replace(/\s+/g, ' ')]
  const content = lines.map((line) => `<w:t xml:space="preserve">${escapeXml(line)}</w:t>`)
  return run(content.join('<w:br/>'), marks)
}

export function inline(
  context: DocxContext,
  node: Node,
  marks: string[],
  isPreformatted = false
): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ? textRuns(node.textContent, marks, isPreformatted) : ''
  }
  if (!(node instanceof HTMLElement) || skippedTags.has(node.tagName)) {
    return ''
  }
  if (node.tagName === 'BR') {
    return run('<w:br/>', marks)
  }
  if (node.tagName === 'IMG') {
    // not every server lets others read its images, the address leads to them at least
    const source = node.getAttribute('src') ?? ''
    const text = [(node as HTMLImageElement).alt, /^https?:/.test(source) ? source : '']
    return (
      context.images.get(node) ?? textRuns(`[${text.filter(Boolean).join(': ') || '…'}]`, marks)
    )
  }
  const color = hexColor(node.style.color)
  const background = hexColor(node.style.backgroundColor)
  const ownMarks = [
    ...marks.filter((mark) => !(color && mark.startsWith('<w:color'))),
    ...(markProperties[node.tagName] ? [markProperties[node.tagName]] : []),
    ...(color ? [`<w:color w:val="${color}"/>`] : []),
    ...(background ? [`<w:shd w:val="clear" w:color="auto" w:fill="${background}"/>`] : [])
  ]
  const url = node.tagName === 'A' ? node.getAttribute('href') : ''
  if (!/^(https?|mailto):/i.test(url ?? '')) {
    return inlineChildren(context, node, ownMarks, isPreformatted)
  }
  const id = context.docx.addLink(url)
  const runs = inlineChildren(context, node, [linkMark, ...ownMarks], isPreformatted)
  return `<w:hyperlink r:id="${id}">${runs}</w:hyperlink>`
}
export function inlineChildren(
  context: DocxContext,
  node: Node,
  marks: string[],
  isPreformatted = false
) {
  return Array.from(node.childNodes)
    .map((child) => inline(context, child, marks, isPreformatted))
    .join('')
}
