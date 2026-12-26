/** Cells of an Excel workbook, read in the browser from its XML parts (an .xlsx is a zip). */

const MAX_ROWS = 100
const MAX_COLS = 26

export interface CellRange {
  sheet: string
  first: { col: number; row: number }
  last: { col: number; row: number }
}

/** 'A' → 1, 'AB' → 28 */
function columnNumber(letters: string) {
  return [...letters.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0)
}

/** 'Sheet1!B2:D5' or 'B2:D5' (first sheet); null if it isn't a range. Capped at 100×26 cells. */
export function parseRange(text: string): CellRange | null {
  const m = text.trim().match(/^(?:(.+)!)?\$?([A-Z]{1,3})\$?(\d+):\$?([A-Z]{1,3})\$?(\d+)$/i)
  if (!m) {
    return null
  }
  const [c1, r1, c2, r2] = [columnNumber(m[2]), +m[3], columnNumber(m[4]), +m[5]]
  const first = { col: Math.min(c1, c2), row: Math.max(1, Math.min(r1, r2)) }
  return {
    sheet: (m[1] || '').replace(/^'(.*)'$/, '$1'),
    first,
    last: {
      col: Math.min(Math.max(c1, c2), first.col + MAX_COLS - 1),
      row: Math.min(Math.max(r1, r2), first.row + MAX_ROWS - 1)
    }
  }
}

function xml(text: string) {
  return new DOMParser().parseFromString(text, 'application/xml')
}
// shortcut: matches unprefixed tags as Excel and LibreOffice write them, not 'x:sheet' style files
function all(doc: Document | Element, tag: string) {
  return Array.from(doc.getElementsByTagName(tag))
}
function textOf(el: Element) {
  return all(el, 't')
    .map((t) => t.textContent || '')
    .join('')
}

/**
 * The values of a range as rows of text, as Excel last calculated them: formulas show their
 * cached result, numbers are shown in the reader's language.
 * shortcut: dates and number formats show the raw value (e.g. 46387), apply styles.xml if needed
 */
export async function readXlsxRange(data: ArrayBuffer, range: CellRange, locale?: string) {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(data)
  async function part(path: string) {
    const file = zip.file(path)
    if (!file) {
      throw new Error(`missing ${path}`)
    }
    return xml(await file.async('string'))
  }

  const workbook = await part('xl/workbook.xml')
  const sheets = all(workbook, 'sheet')
  const sheet = range.sheet ? sheets.find((s) => s.getAttribute('name') === range.sheet) : sheets[0]
  if (!sheet) {
    throw new Error(`no sheet ${range.sheet}`)
  }
  const relId = sheet.getAttribute('r:id')
  const rel = all(await part('xl/_rels/workbook.xml.rels'), 'Relationship').find(
    (r) => r.getAttribute('Id') === relId
  )
  const target = rel?.getAttribute('Target') || ''
  const sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target}`
  const shared = zip.file('xl/sharedStrings.xml')
    ? all(await part('xl/sharedStrings.xml'), 'si').map(textOf)
    : []

  const rows = Array.from({ length: range.last.row - range.first.row + 1 }, () =>
    Array<string>(range.last.col - range.first.col + 1).fill('')
  )
  for (const c of all(await part(sheetPath), 'c')) {
    const ref = (c.getAttribute('r') || '').match(/^([A-Z]+)(\d+)$/)
    if (!ref) {
      continue
    }
    const col = columnNumber(ref[1]) - range.first.col
    const row = +ref[2] - range.first.row
    if (row < 0 || col < 0 || row >= rows.length || col >= rows[0].length) {
      continue
    }
    const type = c.getAttribute('t')
    const value = all(c, 'v')[0]?.textContent ?? ''
    rows[row][col] =
      type === 's'
        ? (shared[+value] ?? '')
        : type === 'inlineStr'
          ? textOf(c)
          : type === 'b'
            ? value === '1'
              ? 'TRUE'
              : 'FALSE'
            : type === 'str' || type === 'e' || value === '' || Number.isNaN(Number(value))
              ? value
              : Number(value).toLocaleString(locale)
  }
  return { sheet: sheet.getAttribute('name') || '', rows }
}
