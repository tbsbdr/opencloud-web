import JSZip from 'jszip'
import { htmlToDocx } from '../../../../src/helpers/docx/htmlToDocx'

const loadImage = () =>
  Promise.resolve({ data: 'iVBORw0KGgo=', extension: 'png' as const, width: 2000, height: 1000 })

async function getDocument(html: string, title = '', load = loadImage) {
  const zip = await JSZip.loadAsync(await (await htmlToDocx(title, html, load)).arrayBuffer())
  const read = (path: string) => zip.file(path).async('string')
  const xml = await read('word/document.xml')
  expect(new DOMParser().parseFromString(xml, 'application/xml').querySelector('parsererror')).toBe(
    null
  )
  return { xml, relations: await read('word/_rels/document.xml.rels'), read }
}
/** The paragraphs of the document as their style and text. */
function getParagraphs(xml: string) {
  const document = new DOMParser().parseFromString(xml, 'application/xml')
  return Array.from(document.getElementsByTagName('w:p')).map((paragraph) => {
    const style = paragraph.getElementsByTagName('w:pStyle')[0]?.getAttribute('w:val')
    return [style, paragraph.textContent].filter(Boolean).join(': ')
  })
}

describe('htmlToDocx', () => {
  it('writes headings, texts and quotes', async () => {
    const { xml } = await getDocument(
      '<h2>Goals</h2><p><strong>All</strong> of us</p><blockquote><p>Wise</p></blockquote>',
      'Travel <2027>'
    )
    expect(getParagraphs(xml)).toEqual([
      'Heading1: Travel <2027>',
      'Heading2: Goals',
      'All of us',
      'Quote: Wise'
    ])
    expect(xml).toMatch(/<w:rPr><w:b\/><\/w:rPr><w:t[^>]*>All</)
  })
  it('nests lists', async () => {
    const { xml } = await getDocument(
      '<ul><li><p>One</p><ul><li><p>Deep</p></li></ul></li><li><p>Two</p></li></ul>'
    )
    const levels = [...xml.matchAll(/<w:ilvl w:val="(\d)"\/><w:numId w:val="1"\/>/g)]
    expect(levels.map(([, level]) => level)).toEqual(['0', '1', '0'])
  })
  it('adds the title only if the page has none of its own', async () => {
    expect(getParagraphs((await getDocument('<p>a</p>', 'Plan')).xml)).toEqual([
      'Heading1: Plan',
      'a'
    ])
    expect(getParagraphs((await getDocument('<h1>Own</h1>', 'Plan')).xml)).toEqual([
      'Heading1: Own'
    ])
  })
  it('keeps merged cells of a table', async () => {
    const { xml } = await getDocument(
      '<table><tr><th colspan="2">Head</th></tr><tr><td rowspan="2">A</td><td>B</td></tr><tr><td>C</td></tr></table>'
    )
    expect(xml).toContain('<w:gridSpan w:val="2"/>')
    expect(xml).toContain('<w:vMerge w:val="restart"/>')
    expect(xml).toContain('<w:vMerge/>')
  })
  it('writes sections and cards', async () => {
    const { xml, relations } = await getDocument(
      '<div class="oc-details"><div class="oc-details-summary">Costs</div><div class="oc-details-content"><p>100</p></div></div>' +
        '<div data-link-card=""><a href="https://opencloud.eu/"><strong>Cloud</strong><span>https://opencloud.eu/</span></a></div>'
    )
    expect(getParagraphs(xml)).toEqual(['Heading1', 'Costs', '100', 'Cloudhttps://opencloud.eu/'])
    expect(xml).toContain('<w:br/>')
    expect(relations).toContain('Target="https://opencloud.eu/" TargetMode="External"')
  })
  it('leaves out an image that can not be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const blob = await htmlToDocx('', '<p>a <img src="x" alt="Logo"></p>', () =>
      Promise.reject(new Error())
    )
    const zip = await JSZip.loadAsync(await blob.arrayBuffer())
    expect(await zip.file('word/document.xml').async('string')).toContain('[Logo]')
  })
  it('counts every numbered list on its own', async () => {
    const { read } = await getDocument('<ol><li>a</li></ol><ol start="4"><li>b</li></ol>')
    const numbering = await read('word/numbering.xml')
    expect(numbering).toContain('w:numId="2"')
    expect(numbering).toMatch(/w:numId="3".*<w:startOverride w:val="4"\/>/)
  })
  it('fits a big image into the page', async () => {
    const { xml } = await getDocument('<img src="x">')
    expect(xml).toContain('<wp:extent cx="6120000" cy="3060000"/>')
  })
  it('fits a high image into the page', async () => {
    const { xml } = await getDocument('<img src="x">', '', async () => ({
      ...(await loadImage()),
      height: 4000
    }))
    expect(xml).toContain('<wp:extent cx="4625000" cy="9250000"/>')
  })
  it('keeps two tables apart', async () => {
    const table = '<table><tr><td>a</td></tr></table>'
    expect((await getDocument(`${table}${table}`)).xml).toContain('</w:tbl><w:p/><w:tbl>')
  })
  it('names an image of a server that keeps it for itself', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { xml } = await getDocument('<img src="https://a.eu/b.png">', '', () =>
      Promise.reject(new Error())
    )
    expect(xml).toContain('[https://a.eu/b.png]')
  })
  it('only links to addresses that are safe', async () => {
    const { relations, xml } = await getDocument('<p><a href="javascript:alert(1)">x</a></p>')
    expect(relations).not.toContain('javascript')
    expect(xml).toContain('>x</w:t>')
  })
  it('keeps line breaks in code, tasks and characters XML has no place for', async () => {
    const { xml } = await getDocument(
      '<pre><code>a\nb</code></pre><ul data-type="taskList"><li data-checked="true"><label><input type="checkbox"></label><div><p>Done\u0001</p></div></li></ul>'
    )
    expect(xml).toMatch(/>a<\/w:t><w:br\/><w:t[^>]*>b</)
    expect(xml).toMatch(/☑ .*Done</)
  })
})
