import JSZip from 'jszip'

const relations = ['worksheets/sheet1.xml', 'worksheets/sheet2.xml']
  .map((target, index) => `<Relationship Id="r${index + 1}" Target="${target}"/>`)
  .join('')

/** An Excel file with a visible sheet and a hidden one, style 1 is a percentage. */
export function createWorkbook(sheet: string) {
  const zip = new JSZip()
  zip.file(
    'xl/workbook.xml',
    '<workbook xmlns:r="r"><sheets><sheet name="Plan &amp; Co" r:id="r1"/><sheet name="Secret" state="hidden" r:id="r2"/></sheets></workbook>'
  )
  zip.file('xl/_rels/workbook.xml.rels', `<Relationships>${relations}</Relationships>`)
  zip.file(
    'xl/styles.xml',
    '<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="9"/></cellXfs></styleSheet>'
  )
  zip.file('xl/worksheets/sheet1.xml', sheet)
  zip.file('xl/worksheets/sheet2.xml', '<worksheet><c r="A1"><v>7</v></c></worksheet>')
  return zip.generateAsync({ type: 'arraybuffer' })
}
