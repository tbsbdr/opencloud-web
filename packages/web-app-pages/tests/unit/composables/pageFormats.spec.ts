import { describe, it, expect } from 'vitest'
import JSZip from 'jszip'
import { htmlToDocx } from '../../../src/composables/pageFormats'

describe('htmlToDocx', () => {
  it('packs the page as an HTML chunk of a Word document', async () => {
    const blob = await htmlToDocx('Travel <2027>', '<p>Hello</p>')
    const zip = await JSZip.loadAsync(await blob.arrayBuffer())
    expect(Object.keys(zip.files)).toEqual(
      expect.arrayContaining([
        '[Content_Types].xml',
        '_rels/.rels',
        'word/document.xml',
        'word/_rels/document.xml.rels',
        'word/page.html'
      ])
    )
    expect(await zip.file('word/document.xml')!.async('string')).toContain(
      '<w:altChunk r:id="page"/>'
    )
    const html = await zip.file('word/page.html')!.async('string')
    expect(html).toContain('<h1>Travel &#60;2027&#62;</h1><p>Hello</p>')
  })
})
