import JSZip from 'jszip'
import { pptxToHtml } from '../../../../src/helpers/import/pptxToHtml'
import { xlsxToHtml } from '../../../../src/helpers/import/xlsxToHtml'

function pack(files: Record<string, string>) {
  const zip = new JSZip()
  for (const [path, content] of Object.entries(files)) {
    zip.file(path, content)
  }
  return zip.generateAsync({ type: 'arraybuffer' })
}
const relations = (...targets: string[]) =>
  `<Relationships>${targets.map((target, i) => `<Relationship Id="r${i + 1}" Target="${target}"/>`).join('')}</Relationships>`

describe('xlsxToHtml', () => {
  const cell = (ref: string, text: string) =>
    `<c r="${ref}" t="inlineStr"><is><t>${text}</t></is></c>`
  const workbook = (sheet: string) =>
    pack({
      'xl/workbook.xml':
        '<workbook xmlns:r="r"><sheets><sheet name="Plan &amp; Co" r:id="r1"/><sheet name="Secret" state="hidden" r:id="r2"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': relations('worksheets/sheet1.xml', 'worksheets/sheet2.xml'),
      'xl/worksheets/sheet1.xml': sheet,
      'xl/worksheets/sheet2.xml': `<worksheet>${cell('A1', 'hidden')}</worksheet>`
    })

  it('makes a table of every visible sheet, from its first filled cell on', async () => {
    const data = await workbook(
      `<worksheet>${cell('B2', 'Head')}${cell('B3', '&lt;b&gt;')}${cell('C3', 'x')}<mergeCells><mergeCell ref="B2:C2"/></mergeCells></worksheet>`
    )
    expect(await xlsxToHtml(data, { cutNote: 'cut' })).toBe(
      '<h2>Plan &amp; Co</h2><table><tr><th rowspan="1" colspan="2"><p>Head</p></th></tr><tr><td><p>&lt;b&gt;</p></td><td><p>x</p></td></tr></table>'
    )
  })
  it('tells if a sheet is too big', async () => {
    const data = await workbook(`<worksheet>${cell('A1', 'a')}${cell('A900', 'z')}</worksheet>`)
    const html = await xlsxToHtml(data, { cutNote: 'cut' })
    expect(html).toContain('<em>cut</em>')
    expect(html.match(/<tr>/g)).toHaveLength(500)
  })
})

describe('pptxToHtml', () => {
  const shape = (type: string, body: string) =>
    `<p:sp><p:nvSpPr><p:nvPr><p:ph type="${type}"/></p:nvPr></p:nvSpPr><p:txBody>${body}</p:txBody></p:sp>`
  const text = (value: string, properties = '') =>
    `<a:p>${properties}<a:r><a:t>${value}</a:t></a:r></a:p>`
  const slide = (shapes: string) =>
    `<p:sld xmlns:p="p" xmlns:a="a" xmlns:r="r"><p:cSld><p:spTree>${shapes}</p:spTree></p:cSld></p:sld>`

  it('makes a section of every slide, in their order', async () => {
    const data = await pack({
      'ppt/presentation.xml':
        '<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst><p:sldId r:id="r2"/><p:sldId r:id="r1"/></p:sldIdLst></p:presentation>',
      'ppt/_rels/presentation.xml.rels': relations('slides/slide1.xml', 'slides/slide2.xml'),
      'ppt/slides/slide1.xml': slide(
        '<p:pic><p:nvPicPr><p:cNvPr descr="Logo"/></p:nvPicPr><p:blipFill><a:blip r:embed="r1"/></p:blipFill></p:pic><p:graphicFrame/>' +
          shape('sldNum', text('7'))
      ),
      'ppt/slides/_rels/slide1.xml.rels': relations('../media/a.png'),
      'ppt/media/a.png': 'png',
      'ppt/slides/slide2.xml': slide(
        shape('title', text('Atlas &amp; more')) +
          shape('body', text('One') + text('Deep', '<a:pPr lvl="1"/>') + text('Two'))
      )
    })
    const html = await pptxToHtml(data, {
      slideTitle: (number) => `Slide ${number}`,
      missingNote: 'missing',
      embedImage: () => Promise.resolve('data:stub')
    })
    expect(html).toBe(
      '<h2>Atlas &amp; more</h2><ul><li><p>One</p><ul><li><p>Deep</p></li></ul></li><li><p>Two</p></li></ul>' +
        '<h2>Slide 2</h2><img src="data:stub" alt="Logo"><p><em>missing</em></p>'
    )
  })
})
