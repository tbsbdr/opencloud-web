import escape from 'lodash-es/escape'
import { type Cell, type Merge, openWorkbook } from '@opencloud-eu/web-pkg/editor'

// more makes the editor slow
const maxRows = 500
const maxCols = 50
const maxRowsOfAllSheets = 1000

// `Math.min(...values)` fails with that many values
function getRange(values: number[]) {
  return values.reduce(
    ([min, max], value) => [Math.min(min, value), Math.max(max, value)],
    [Infinity, -Infinity]
  )
}

function tableHtml(cells: Cell[], merges: Merge[], rowCount: number) {
  const [top, lastRow] = getRange(cells.map(({ row }) => row))
  const [left, lastCol] = getRange(cells.map(({ col }) => col))
  const bottom = Math.min(lastRow, top + rowCount - 1)
  const right = Math.min(lastCol, left + maxCols - 1)
  const key = (row: number, col: number) => `${row}:${col}`
  const texts = new Map(cells.map(({ row, col, text }) => [key(row, col), text]))
  const spans = new Map<string, string>()
  const covered = new Set<string>()
  for (const { row, col, ...merge } of merges) {
    const rowspan = Math.min(merge.rowspan, bottom - row + 1)
    const colspan = Math.min(merge.colspan, right - col + 1)
    if (row < top || col < left || rowspan < 1 || colspan < 1) {
      continue
    }
    spans.set(key(row, col), ` rowspan="${rowspan}" colspan="${colspan}"`)
    for (let r = row; r < row + rowspan; r++) {
      for (let c = col; c < col + colspan; c++) {
        covered.add(key(r, c))
      }
    }
  }
  let html = ''
  for (let row = top; row <= bottom; row++) {
    const tag = row === top ? 'th' : 'td'
    html += '<tr>'
    for (let col = left; col <= right; col++) {
      const id = key(row, col)
      if (!covered.has(id) || spans.has(id)) {
        const text = escape(texts.get(id) ?? '').replace(/\n/g, '<br>')
        html += `<${tag}${spans.get(id) ?? ''}><p>${text}</p></${tag}>`
      }
    }
    html += '</tr>'
  }
  return {
    html: `<table>${html}</table>`,
    rowCount: bottom - top + 1,
    isCut: lastRow > bottom || lastCol > right
  }
}

/** Every visible sheet of an Excel workbook as a heading and a table of its values. */
export async function xlsxToHtml(
  data: ArrayBuffer,
  { locale, cutNote }: { locale?: string; cutNote: string }
) {
  const { sheets, readSheet } = await openWorkbook(data, locale)
  if (!sheets.length) {
    throw new Error('The workbook has no sheets')
  }
  let html = ''
  let freeRows = maxRowsOfAllSheets
  for (const { path, name } of sheets.filter(({ isHidden }) => !isHidden)) {
    const { cells, merges } = await readSheet(path)
    const filled = cells.filter(({ text }) => text.trim())
    if (!filled.length) {
      continue
    }
    const note = `<p><em>${escape(cutNote)}</em></p>`
    html += `<h2>${escape(name)}</h2>`
    if (!freeRows) {
      html += note
      continue
    }
    const table = tableHtml(filled, merges, Math.min(maxRows, freeRows))
    freeRows -= table.rowCount
    html += `${table.isCut ? note : ''}${table.html}`
  }
  return html
}
