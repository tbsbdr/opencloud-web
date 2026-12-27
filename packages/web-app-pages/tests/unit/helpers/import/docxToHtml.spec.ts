import { htmlToDocx } from '../../../../src/helpers/docx/htmlToDocx'
import { docxToHtml } from '../../../../src/helpers/import/docxToHtml'

const image = { data: 'iVBORw0KGgo=', extension: 'png' as const, width: 20, height: 10 }

/** What is left of a page after it was a Word document. */
async function convert(html: string, embedImage = () => Promise.resolve('data:image/png,x')) {
  const document = await htmlToDocx('Travel <2027>', html, () => Promise.resolve(image))
  return docxToHtml(await document.arrayBuffer(), { missingNote: 'missing', embedImage })
}

describe('docxToHtml', () => {
  it('keeps the structure', async () => {
    const lists = '<ul><li>One<ul><li>Deep</li></ul></li><li>Two</li></ul><ol><li>First</li></ol>'
    const html = await convert(
      `<h2>Goals</h2><p><strong>All</strong> of <em>us</em></p>${lists}<p><a href="https://opencloud.eu/">Link</a></p>`
    )
    expect(html).toBe(
      `<h1>Travel &lt;2027&gt;</h1><h2>Goals</h2><p><strong>All</strong> of <em>us</em></p>${lists}<p><a href="https://opencloud.eu/">Link</a></p>`
    )
  })
  it('keeps merged cells, quotes and code', async () => {
    const html = await convert(
      '<table><tr><th colspan="2">Head</th></tr><tr><td>A</td><td>B</td></tr></table><blockquote><p>Wise</p></blockquote><pre>a\nb</pre>'
    )
    expect(html).toContain('colspan="2"')
    expect(html).toContain('<blockquote><p>Wise</p></blockquote>')
    expect(html).toMatch(/<pre>a<br \/>b<\/pre>/)
  })
  it('embeds images, but goes on without one that can not be drawn', async () => {
    expect(await convert('<p><img src="x" alt="Logo"></p>')).toContain('src="data:image/png,x"')
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const html = await convert('<p>a <img src="x"></p>', () => Promise.reject(new Error()))
    expect(html).toContain('a <em>missing</em>')
  })
})
