import escape from 'lodash-es/escape'
import { toDataUrl } from './images'
import { findElements, findChildren, openPackage } from '@opencloud-eu/web-pkg/editor'

const imageTypes: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
  webp: 'image/webp'
}

interface Paragraph {
  html: string
  level: number
  list: 'ul' | 'ol' | null
}

function paragraphsHtml(paragraphs: Paragraph[]) {
  let html = ''
  const open: string[] = []
  function closeTo(depth: number) {
    while (open.length > depth) {
      html += `</li></${open.pop()}>`
    }
  }
  for (const { html: text, level, list } of paragraphs) {
    if (!list) {
      closeTo(0)
      html += `<p>${text}</p>`
      continue
    }
    // a level can't be skipped, there would be no item to nest it in
    const depth = Math.min(level + 1, open.length + 1)
    closeTo(depth)
    if (open.length === depth && open[depth - 1] !== list) {
      closeTo(depth - 1)
    }
    if (open.length === depth) {
      html += '</li>'
    } else {
      html += `<${list}>`
      open.push(list)
    }
    html += `<li><p>${text}</p>`
  }
  closeTo(0)
  return html
}

function runHtml(run: Element, links: Map<string, string>) {
  if (run.tagName === 'a:br') {
    return '<br>'
  }
  if (!['a:r', 'a:fld'].includes(run.tagName)) {
    return ''
  }
  const [properties] = findChildren(run, 'a:rPr')
  let html = escape(findChildren(run, 'a:t')[0]?.textContent ?? '')
  if (!html.trim()) {
    return html
  }
  const isSet = (name: string) => ['1', 'true'].includes(properties?.getAttribute(name))
  if (isSet('b')) {
    html = `<strong>${html}</strong>`
  }
  if (isSet('i')) {
    html = `<em>${html}</em>`
  }
  if (/^(sng|dbl)Strike$/.test(properties?.getAttribute('strike') ?? '')) {
    html = `<s>${html}</s>`
  }
  const [link] = findChildren(properties, 'a:hlinkClick')
  const url = links.get(link?.getAttribute('r:id')) ?? ''
  return /^(https?|mailto):/i.test(url) ? `<a href="${escape(url)}">${html}</a>` : html
}

function readParagraphs(body: Element | undefined, links: Map<string, string>, isList = false) {
  return findChildren(body, 'a:p')
    .map((paragraph): Paragraph => {
      const [properties] = findChildren(paragraph, 'a:pPr')
      const has = (tag: string) => findChildren(properties, tag).length > 0
      const isBulleted = has('a:buChar') || (isList && !has('a:buNone'))
      return {
        html: Array.from(paragraph.children)
          .map((run) => runHtml(run, links))
          .join(''),
        level: Number(properties?.getAttribute('lvl') ?? 0),
        list: has('a:buAutoNum') ? 'ol' : isBulleted ? 'ul' : null
      }
    })
    .filter(({ html }) => html.replace(/<br>/g, '').trim())
}

function tableHtml(table: Element, links: Map<string, string>) {
  const rows = findChildren(table, 'a:tr').map((row, index) => {
    const tag = index ? 'td' : 'th'
    const cells = findChildren(row, 'a:tc')
      // covered by a merged cell
      .filter((cell) => !cell.getAttribute('hMerge') && !cell.getAttribute('vMerge'))
      .map((cell) => {
        const colspan = cell.getAttribute('gridSpan') ?? '1'
        const rowspan = cell.getAttribute('rowSpan') ?? '1'
        const content = paragraphsHtml(readParagraphs(findChildren(cell, 'a:txBody')[0], links))
        return `<${tag} colspan="${Number(colspan)}" rowspan="${Number(rowspan)}">${content || '<p></p>'}</${tag}>`
      })
    return `<tr>${cells.join('')}</tr>`
  })
  return `<table>${rows.join('')}</table>`
}

/**
 * Every slide of a PowerPoint presentation as a heading with its texts, tables and images. The
 * layout is lost, and what can't be drawn here, e.g. a chart, leaves a note.
 */
export async function pptxToHtml(
  data: ArrayBuffer,
  {
    slideTitle,
    missingNote,
    embedImage = toDataUrl
  }: {
    slideTitle: (number: number) => string
    missingNote: string
    embedImage?: (image: Blob) => Promise<string>
  }
) {
  const { part, binary, relations } = await openPackage(data)
  const presentationPath = 'ppt/presentation.xml'
  const slides = await relations(presentationPath)
  const slidePaths = findElements(await part(presentationPath), 'p:sldId').map((slide) =>
    slides.get(slide.getAttribute('r:id'))
  )
  const missing = `<p><em>${escape(missingNote)}</em></p>`

  async function imageHtml(picture: Element, links: Map<string, string>) {
    const path = links.get(findElements(picture, 'a:blip')[0]?.getAttribute('r:embed')) ?? ''
    const type = imageTypes[path.split('.').pop().toLowerCase()]
    const content = type && (await binary(path))
    if (!content) {
      return missing
    }
    try {
      const alt = findElements(picture, 'p:cNvPr')[0]?.getAttribute('descr') ?? ''
      return `<img src="${await embedImage(new Blob([content], { type }))}" alt="${escape(alt)}">`
    } catch {
      return missing
    }
  }

  async function slideHtml(path: string, number: number) {
    const slide = await part(path)
    const links = await relations(path)
    let title = ''
    let body = ''

    async function readShapes(parent: Element) {
      for (const shape of Array.from(parent.children)) {
        if (shape.tagName === 'p:grpSp') {
          await readShapes(shape)
        } else if (shape.tagName === 'mc:AlternateContent') {
          // the newer variant or the one for older programs, one of them is known here
          const [variant] = [
            ...findChildren(shape, 'mc:Fallback'),
            ...findChildren(shape, 'mc:Choice')
          ]
          await readShapes(variant)
        } else if (shape.tagName === 'p:pic') {
          body += await imageHtml(shape, links)
        } else if (shape.tagName === 'p:graphicFrame') {
          const [table] = findElements(shape, 'a:tbl')
          body += table ? tableHtml(table, links) : missing
        } else if (shape.tagName === 'p:sp') {
          readText(shape)
        }
      }
    }
    function readText(shape: Element) {
      const [placeholder] = findElements(shape, 'p:ph')
      const type = placeholder?.getAttribute('type') ?? (placeholder ? 'body' : '')
      if (['dt', 'ftr', 'sldNum', 'hdr'].includes(type)) {
        return
      }
      const isList = ['body', 'obj'].includes(type)
      const paragraphs = readParagraphs(findChildren(shape, 'p:txBody')[0], links, isList)
      if (['title', 'ctrTitle'].includes(type) && !title) {
        title = paragraphs.map(({ html }) => html).join(' ')
      } else {
        body += paragraphsHtml(paragraphs)
      }
    }

    await readShapes(findElements(slide, 'p:spTree')[0])
    return `<h2>${title.replace(/<br>/g, ' ') || escape(slideTitle(number))}</h2>${body}`
  }

  let html = ''
  for (const [index, path] of slidePaths.entries()) {
    html += await slideHtml(path, index + 1)
  }
  return html
}
