import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { docxToHtml, splitTitle } from '../../../src/composables/docxImport'

const fixture = readFileSync(join(__dirname, '../fixtures/richtlinie.docx'))

describe('docxToHtml', () => {
  it('keeps the structure of a Word document', async () => {
    const data = fixture.buffer.slice(fixture.byteOffset, fixture.byteOffset + fixture.byteLength)
    const html = await docxToHtml(data, () => Promise.resolve('data:image/png;base64,stub'))
    expect(html).toContain('<h1>Reiserichtlinie 2027</h1>')
    expect(html).toContain('<h2>Grundsätze</h2>')
    expect(html).toContain('<strong>alle Mitarbeitenden</strong>')
    expect(html).toContain('<em>1. Januar</em>')
    expect(html).toContain('<u>Wichtig:</u>')
    expect(html).toMatch(/<ul><li>Bahn vor Flug bis 600 km<\/li>/)
    expect(html).toContain('<ol><li>Antrag stellen</li>')
    expect(html).toContain('<table>')
    expect(html).toContain('href="https://opencloud.eu/"')
    expect(html).toContain('<img src="data:image/png;base64,stub"')
  })
})

describe('splitTitle', () => {
  const h = (level: number, text: string) => ({
    type: 'heading',
    attrs: { level },
    content: [{ type: 'text', text }]
  })
  const p = { type: 'paragraph', content: [{ type: 'text', text: 'Body' }] }

  it('takes a leading main heading as the title', () => {
    const { title, doc } = splitTitle({ type: 'doc', content: [h(1, ' Policy '), p] })
    expect(title).toBe('Policy')
    expect(doc.content).toEqual([p])
  })
  it('leaves other documents alone', () => {
    const doc = { type: 'doc', content: [h(2, 'Intro'), p] }
    expect(splitTitle(doc)).toEqual({ title: '', doc })
    expect(splitTitle({ type: 'doc', content: [h(1, ' '), p] }).title).toBe('')
  })
})
