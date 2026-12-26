import { parseCellRange, readCellRange } from '../../../../../src/editor/helpers/office/cellRange'
import { openWorkbook } from '../../../../../src/editor/helpers/office/xlsxWorkbook'
import { createWorkbook } from './createWorkbook'

const workbook = createWorkbook(
  '<worksheet><c r="A1"><v>1</v></c><c r="C2"><v>2</v></c><c r="A9"><v>9</v></c></worksheet>'
).then((data) => openWorkbook(data))

describe('parseCellRange', () => {
  it.each([
    ['B2:D5', '', [2, 2, 4, 5], false],
    ['$d$5:b2', '', [2, 2, 4, 5], false],
    ["'It''s 2027'!A1:B2", "It's 2027", [1, 1, 2, 2], false],
    ['Sheet1!A1:ZZ9999', 'Sheet1', [1, 1, 26, 100], true],
    [' ', '', [1, 1, 8, 20], false]
  ])('reads %s', (text, sheet, [firstCol, firstRow, lastCol, lastRow], isCut) => {
    expect(parseCellRange(text)).toEqual({
      sheet,
      first: { col: firstCol, row: firstRow },
      last: { col: lastCol, row: lastRow },
      isCut
    })
  })
  it.each(['A1', 'foo', '1:2'])('refuses %s', (text) => {
    expect(parseCellRange(text)).toBe(null)
  })
})

describe('readCellRange', () => {
  it.each([
    { range: '', rows: 9, first: ['1', '', ''] },
    { range: 'B1:D5', rows: 2, first: ['', ''] },
    { range: 'plan & co!A1:A1', rows: 1, first: ['1'] },
    { range: 'secret!A1:B2', rows: 1, first: ['7'] },
    { range: 'E1:F5', rows: 0, first: undefined }
  ])('reads the cells of "$range"', async ({ range, rows, first }) => {
    const result = await readCellRange(await workbook, parseCellRange(range))
    expect(result.rows).toHaveLength(rows)
    expect(result.rows[0]).toEqual(first)
  })
  it('fails without the sheet', async () => {
    await expect(readCellRange(await workbook, parseCellRange('Gone!A1:B2'))).rejects.toThrow()
  })
})
