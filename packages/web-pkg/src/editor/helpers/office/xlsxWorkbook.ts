import { findElements, findChildren, openPackage } from './ooxml'

/** 'A' → 1, 'AB' → 28 */
export function getColumnNumber(letters: string) {
  return [...letters.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0)
}

export interface CellPosition {
  col: number
  row: number
}

export interface CellRange {
  first: CellPosition
  last: CellPosition
}

export interface Cell {
  col: number
  row: number
  text: string
}

/** 'B2:D5' of merged cells */
export interface Merge {
  col: number
  row: number
  colspan: number
  rowspan: number
}

// the formats Excel knows by number, without writing them to the file
const builtInFormats: Record<number, string> = {
  1: '0',
  2: '0.00',
  3: '#,##0',
  4: '#,##0.00',
  9: '0%',
  10: '0.00%',
  14: 'dd/mm/yyyy',
  15: 'dd/mmm/yy',
  16: 'dd/mmm',
  17: 'mmm/yy',
  18: 'h:mm',
  19: 'h:mm:ss',
  20: 'h:mm',
  21: 'h:mm:ss',
  22: 'dd/mm/yyyy h:mm',
  37: '#,##0',
  38: '#,##0',
  39: '#,##0.00',
  40: '#,##0.00',
  45: 'mm:ss',
  46: '[h]:mm:ss'
}

// more digits than Excel has are only errors of rounding
function formatGeneral(value: number, locale?: string) {
  return value.toLocaleString(locale, { useGrouping: false, maximumSignificantDigits: 15 })
}

/** Days as hours, minutes or seconds that don't stop at the end of a day, e.g. working hours. */
function formatDuration(days: number, unit: string, hasSeconds: boolean) {
  const seconds = Math.round(Math.abs(days) * 86400)
  const pad = (n: number) => Math.floor(n).toString().padStart(2, '0')
  const parts = {
    h: [pad(seconds / 3600), pad((seconds / 60) % 60), ...(hasSeconds ? [pad(seconds % 60)] : [])],
    m: [pad(seconds / 60), ...(hasSeconds ? [pad(seconds % 60)] : [])],
    s: [seconds.toString()]
  }[unit]
  return `${days < 0 ? '-' : ''}${parts.join(':')}`
}

/** A number the way its format in Excel means it: as date, time, percentage or amount. */
export function formatNumber(value: number, format = '', locale?: string, is1904 = false) {
  const [section] = format.split(';')
  // [$€-407] is a currency, other brackets are colors and conditions
  const currency = section.match(/\[\$([^\]-]+)/)?.[1] ?? section.match(/[€$£¥]/)?.[0]
  const pattern = section.replace(/"[^"]*"|\\.|\[[^\]]*\]|_.|\*./g, '')
  const elapsedUnit = section.match(/\[([hms])+\]/i)?.[1].toLowerCase()
  const hasSeconds = /s/i.test(pattern)
  if (elapsedUnit) {
    return formatDuration(value, elapsedUnit, hasSeconds)
  }
  // without a pattern, and those nobody needs in a text: fractions and powers of ten
  if (/^General/i.test(pattern) || (/[E/]/.test(pattern) && !/[ymdhs]/i.test(pattern))) {
    return formatGeneral(value, locale)
  }
  const hasDate = /[yd]/i.test(pattern) || (/m/i.test(pattern) && !/[hs]/i.test(pattern))
  const hasTime = /[hs]/i.test(pattern)
  if (hasSeconds && !hasDate && !/h/i.test(pattern)) {
    return formatDuration(((value * 24) % 1) / 24, 'm', true)
  }
  if (hasDate || hasTime) {
    // days since 1899-12-30, or since 1904 in files of old Macs
    const days = value + (is1904 ? 1462 : 0) - 25569
    const date = new Date(Math.round(days * 86400) * 1000)
    if (Number.isNaN(date.getTime())) {
      return String(value)
    }
    return date.toLocaleString(locale, {
      timeZone: 'UTC',
      ...(hasDate && { year: 'numeric', month: '2-digit', day: '2-digit' }),
      ...(hasTime && { hour: '2-digit', minute: '2-digit' }),
      ...(hasSeconds && { second: '2-digit' })
    })
  }
  const isPercent = pattern.includes('%')
  if (!/[0#?]/.test(pattern)) {
    return formatGeneral(value, locale)
  }
  const [integer, decimals = ''] = pattern.replace(/[^0#?.,]/g, '').split('.')
  const countZeros = (digits: string) => digits.replace(/[^0]/g, '').length
  const number = (isPercent ? value * 100 : value).toLocaleString(locale, {
    useGrouping: integer.includes(','),
    // leading zeros, e.g. of a postcode
    minimumIntegerDigits: Math.min(Math.max(countZeros(integer), 1), 21),
    minimumFractionDigits: Math.min(countZeros(decimals), 20),
    maximumFractionDigits: Math.min(decimals.length, 20)
  })
  if (isPercent) {
    return `${number} %`
  }
  return currency ? `${number} ${currency}` : number
}

function textOf(element: Element) {
  return (
    findElements(element, 't')
      // how Japanese text is read, Excel shows that above the text at most
      .filter(({ parentElement }) => parentElement?.localName !== 'rPh')
      .map((t) => t.textContent || '')
      .join('')
  )
}

export type Workbook = Awaited<ReturnType<typeof openWorkbook>>

/** The sheets of an Excel workbook with the values as Excel last calculated them. */
export async function openWorkbook(data: ArrayBuffer, locale?: string) {
  const { has, part, relations } = await openPackage(data)
  const workbookPath = 'xl/workbook.xml'
  const workbook = await part(workbookPath)
  const targets = await relations(workbookPath)
  const is1904 = ['1', 'true'].includes(
    findElements(workbook, 'workbookPr')[0]?.getAttribute('date1904')
  )
  const shared = has('xl/sharedStrings.xml')
    ? findElements(await part('xl/sharedStrings.xml'), 'si').map(textOf)
    : []
  const formats = await readFormats()

  const sheets = findElements(workbook, 'sheet')
    .map((sheet) => ({
      name: sheet.getAttribute('name') || '',
      path: targets.get(sheet.getAttribute('r:id')) || '',
      isHidden: !!sheet.getAttribute('state') && sheet.getAttribute('state') !== 'visible'
    }))
    // a chart can be a sheet as well
    .filter(({ path }) => path.includes('worksheets/'))

  /** the number format of every cell style */
  async function readFormats() {
    if (!has('xl/styles.xml')) {
      return []
    }
    const styles = await part('xl/styles.xml')
    const custom = new Map(
      findElements(styles, 'numFmt').map((format) => [
        format.getAttribute('numFmtId'),
        format.getAttribute('formatCode')
      ])
    )
    return findChildren(findElements(styles, 'cellXfs')[0], 'xf').map((xf) => {
      const id = xf.getAttribute('numFmtId')
      return custom.get(id) ?? builtInFormats[Number(id)]
    })
  }

  function cellText(cell: Element) {
    const type = cell.getAttribute('t')
    const value = findElements(cell, 'v')[0]?.textContent ?? ''
    if (type === 's') {
      return shared[Number(value)] ?? ''
    }
    if (type === 'inlineStr') {
      return textOf(cell)
    }
    if (type === 'b') {
      return value === '1' ? 'TRUE' : 'FALSE'
    }
    if (type === 'str' || type === 'e' || value === '' || Number.isNaN(Number(value))) {
      return value
    }
    return formatNumber(Number(value), formats[Number(cell.getAttribute('s'))], locale, is1904)
  }

  /** Only reads the cells inside of `range` if there is one, the others cost time as well. */
  async function readSheet(path: string, range?: CellRange) {
    const isWanted = ({ col, row }: CellPosition) =>
      !range ||
      (col >= range.first.col &&
        col <= range.last.col &&
        row >= range.first.row &&
        row <= range.last.row)
    const sheet = await part(path)
    const cells: Cell[] = []
    let rowElement: Element | null = null
    let row = 0
    let col = 0
    for (const cell of findElements(sheet, 'c')) {
      if (cell.parentElement !== rowElement) {
        rowElement = cell.parentElement
        row = Number(rowElement.getAttribute('r')) || row + 1
        col = 0
      }
      // both are optional, without them a cell follows the one before
      const ref = (cell.getAttribute('r') || '').match(/^([A-Z]+)(\d+)$/)
      col = ref ? getColumnNumber(ref[1]) : col + 1
      row = ref ? Number(ref[2]) : row
      if (isWanted({ col, row })) {
        cells.push({ col, row, text: cellText(cell) })
      }
    }
    const merges = findElements(sheet, 'mergeCell').flatMap((merge): Merge[] => {
      const ref = (merge.getAttribute('ref') || '').match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/)
      if (!ref) {
        return []
      }
      const [col, row] = [getColumnNumber(ref[1]), Number(ref[2])]
      return [
        { col, row, colspan: getColumnNumber(ref[3]) - col + 1, rowspan: Number(ref[4]) - row + 1 }
      ]
    })
    return { cells, merges }
  }

  return { sheets, readSheet }
}
