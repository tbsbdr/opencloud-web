import { type CellRange, getColumnNumber, type Workbook } from './xlsxWorkbook'

// a note is no spreadsheet
const maxRows = 100
const maxCols = 26

export interface SheetRange extends CellRange {
  /** empty for the first sheet */
  sheet: string
  /** whether it was more than a note shows */
  isCut: boolean
}

/** What shows up as long as nobody picked something. */
const startOfWorkbook: SheetRange = {
  sheet: '',
  isCut: false,
  first: { col: 1, row: 1 },
  last: { col: 8, row: 20 }
}

/** `Sheet1!B2:D5` or `B2:D5`, null for anything else. */
export function parseCellRange(text: string): SheetRange | null {
  if (!text.trim()) {
    return startOfWorkbook
  }
  const match = text
    .trim()
    .match(/^(?:(.+)!)?\$?([A-Z]{1,3})\$?(\d{1,7}):\$?([A-Z]{1,3})\$?(\d{1,7})$/i)
  if (!match) {
    return null
  }
  const [, sheet = '', ...corners] = match
  const cols = [corners[0], corners[2]].map(getColumnNumber)
  const rows = [corners[1], corners[3]].map(Number)
  const first = { col: Math.min(...cols), row: Math.max(1, Math.min(...rows)) }
  const last = {
    col: Math.min(Math.max(...cols), first.col + maxCols - 1),
    row: Math.min(Math.max(...rows), first.row + maxRows - 1)
  }
  return {
    sheet: sheet.replace(/^'(.*)'$/, '$1').replaceAll("''", "'"),
    first,
    last,
    isCut: last.col < Math.max(...cols) || last.row < Math.max(...rows)
  }
}

/** The cells of a range as rows of text, without the empty rows and columns at the end. */
export async function readCellRange({ sheets, readSheet }: Workbook, range: SheetRange) {
  const sheet = range.sheet
    ? sheets.find(({ name }) => name.toLowerCase() === range.sheet.toLowerCase())
    : sheets.find(({ isHidden }) => !isHidden)
  if (!sheet) {
    throw new Error(`There is no sheet ${range.sheet}`)
  }
  const { first } = range
  const cells = (await readSheet(sheet.path, range)).cells.filter(({ text }) => !!text)
  const rowCount = Math.max(0, ...cells.map(({ row }) => row - first.row + 1))
  const colCount = Math.max(0, ...cells.map(({ col }) => col - first.col + 1))
  const rows = Array.from({ length: rowCount }, () => Array<string>(colCount).fill(''))
  cells.forEach(({ col, row, text }) => {
    rows[row - first.row][col - first.col] = text
  })
  return { sheet: sheet.name, rows, isCut: range.isCut }
}
