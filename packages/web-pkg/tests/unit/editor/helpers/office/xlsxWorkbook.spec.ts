import { formatNumber, openWorkbook } from '../../../../../src/editor/helpers/office/xlsxWorkbook'
import { createWorkbook } from './createWorkbook'

describe('formatNumber', () => {
  it.each([
    [46387, 'dd/mm/yyyy', '12/31/2026'],
    [46387.5, 'yyyy-mm-dd hh:mm', '12/31/2026, 12:00 PM'],
    [0.125, '0.0%', '12.5 %'],
    [1234.5, '#,##0.00 [$€-407]', '1,234.50 €'],
    [1234.5, '#,##0.00\\ "€";[Red]-#,##0.00', '1,234.50 €'],
    [0.3, 'General', '0.3'],
    [3, undefined, '3'],
    [2026, 'General', '2026'],
    [0.00012, undefined, '0.00012'],
    [0.1 + 0.2, undefined, '0.3'],
    [1067, '00000', '01067'],
    [1234, '0', '1234'],
    [1234, '#,##0', '1,234'],
    [1.5, '[h]:mm', '36:00'],
    [-0.5, '[h]:mm:ss', '-12:00:00'],
    [90 / 86400, 'mm:ss', '01:30'],
    [0.5, 'h:mm:ss', '12:00:00 PM'],
    [1500, '0.00E+00', '1500']
  ])('shows %s as %s', (value, format, text) => {
    expect(formatNumber(value, format, 'en-US').replace(/\u202f/g, ' ')).toBe(text)
  })
})

describe('openWorkbook', () => {
  it('reads values, merged cells and what is hidden', async () => {
    const { sheets, readSheet } = await openWorkbook(
      await createWorkbook(
        '<worksheet><c r="B2" t="inlineStr"><is><t>Head</t><rPh sb="0" eb="4"><t>hed</t></rPh></is></c><c r="B3" s="1"><v>0.5</v></c><mergeCells><mergeCell ref="B2:C2"/></mergeCells></worksheet>'
      )
    )
    expect(sheets.map(({ name, isHidden }) => [name, isHidden])).toEqual([
      ['Plan & Co', false],
      ['Secret', true]
    ])
    expect(await readSheet(sheets[0].path)).toEqual({
      cells: [
        { col: 2, row: 2, text: 'Head' },
        { col: 2, row: 3, text: '50 %' }
      ],
      merges: [{ col: 2, row: 2, colspan: 2, rowspan: 1 }]
    })
  })
  it('reads files of programs that leave out the positions and use other prefixes', async () => {
    const { sheets, readSheet } = await openWorkbook(
      await createWorkbook(
        '<x:worksheet xmlns:x="x"><x:sheetData><x:row><x:c><x:v>1</x:v></x:c><x:c><x:v>2</x:v></x:c></x:row><x:row><x:c><x:v>3</x:v></x:c></x:row></x:sheetData></x:worksheet>'
      )
    )
    expect((await readSheet(sheets[0].path)).cells).toEqual([
      { col: 1, row: 1, text: '1' },
      { col: 2, row: 1, text: '2' },
      { col: 1, row: 2, text: '3' }
    ])
  })
  it('only reads the cells that are asked for', async () => {
    const cells = '<c r="A1"><v>1</v></c><c r="B1"><v>2</v></c><c r="A2"><v>3</v></c>'
    const { sheets, readSheet } = await openWorkbook(
      await createWorkbook(`<worksheet>${cells}</worksheet>`)
    )
    const range = { first: { col: 2, row: 1 }, last: { col: 3, row: 1 } }
    expect((await readSheet(sheets[0].path, range)).cells).toEqual([{ col: 2, row: 1, text: '2' }])
  })
  it('refuses a sheet that is too big once it is unpacked', async () => {
    const data = await createWorkbook('<worksheet/>')
    setUnpackedSize(data, 'xl/worksheets/sheet1.xml', 61 * 1024 * 1024)
    const { sheets, readSheet } = await openWorkbook(data)
    await expect(readSheet(sheets[0].path)).rejects.toThrow('too big')
  })
  it('refuses a damaged file', async () => {
    const { sheets, readSheet } = await openWorkbook(await createWorkbook('<worksheet><c'))
    await expect(readSheet(sheets[0].path)).rejects.toThrow()
  })
})

/** Changes the size a zip states for a file in its directory, so no test has to pack a big one. */
function setUnpackedSize(data: ArrayBuffer, path: string, size: number) {
  const view = new DataView(data)
  const name = new TextEncoder().encode(path)
  for (let start = 0; start + 46 + name.length <= data.byteLength; start++) {
    const isEntry = view.getUint32(start, true) === 0x02014b50
    if (isEntry && name.every((byte, index) => view.getUint8(start + 46 + index) === byte)) {
      view.setUint32(start + 24, size, true)
      return
    }
  }
  throw new Error(`missing ${path}`)
}
