import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { parseRange, readXlsxRange } from '../../../src/composables/xlsxRange'

// made with LibreOffice from: Posten,Satz,Anzahl / Verpflegung,28,3 / Kilometer,0.3,120 / Hotel,120,2
const fixture = readFileSync(join(__dirname, '../fixtures/kosten.xlsx'))
const data = fixture.buffer.slice(fixture.byteOffset, fixture.byteOffset + fixture.byteLength)

describe('parseRange', () => {
  it('reads plain and sheet ranges, in any corner order', () => {
    expect(parseRange('B2:A1')).toEqual({
      sheet: '',
      first: { col: 1, row: 1 },
      last: { col: 2, row: 2 }
    })
    expect(parseRange("'My sheet'!$C$3:D4")?.sheet).toBe('My sheet')
    expect(parseRange('A1')).toBeNull()
  })

  it('caps big ranges', () => {
    expect(parseRange('A1:ZZ100000')?.last).toEqual({ col: 26, row: 100 })
  })
})

describe('readXlsxRange', () => {
  it('reads the cells of a range as text', async () => {
    const { rows } = await readXlsxRange(data, parseRange('A1:C3')!, 'en-US')
    expect(rows).toEqual([
      ['Posten', 'Satz', 'Anzahl'],
      ['Verpflegung', '28', '3'],
      ['Kilometer', '0.3', '120']
    ])
  })

  it('leaves cells outside the data empty', async () => {
    const { rows } = await readXlsxRange(data, parseRange('C4:D5')!, 'en-US')
    expect(rows).toEqual([
      ['2', ''],
      ['', '']
    ])
  })

  it('fails for an unknown sheet', async () => {
    await expect(readXlsxRange(data, parseRange('Nope!A1:B2')!)).rejects.toThrow('no sheet')
  })
})
