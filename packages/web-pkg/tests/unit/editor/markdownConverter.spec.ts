import type { JSONContent } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { createMarkdownConverter } from '../../../src/editor'
import { Callout } from '../../../src/editor/extensions/callout'
import { Column, Columns } from '../../../src/editor/extensions/columns'
import { DateChip } from '../../../src/editor/extensions/dateChip'
import { LinkCard } from '../../../src/editor/extensions/linkCard'
import { Details, DetailsContent, DetailsSummary } from '../../../src/editor/extensions/details'

const { toMarkdown, fromMarkdown } = createMarkdownConverter([
  StarterKit,
  Callout,
  Column,
  Columns,
  DateChip,
  Details,
  DetailsContent,
  DetailsSummary,
  LinkCard
])

function text(value: string): JSONContent {
  return { type: 'text', text: value }
}
function paragraph(value: string): JSONContent {
  return { type: 'paragraph', content: [text(value)] }
}
function write(...content: JSONContent[]) {
  return toMarkdown({ type: 'doc', content })
}

describe('createMarkdownConverter', () => {
  it('writes boxes as quotes', () => {
    const content = [paragraph('Mind the date'), paragraph('Really')]
    expect(write({ type: 'callout', attrs: { variant: 'info' }, content })).toBe(
      '> Mind the date\n>\n> Really'
    )
  })
  it('writes sections as their bold title and the content', () => {
    const section = {
      type: 'details',
      content: [
        { type: 'detailsSummary', content: [text('Costs')] },
        { type: 'detailsContent', content: [paragraph('100')] }
      ]
    }
    expect(write(section)).toBe('**Costs**\n\n100')
  })
  it('writes columns one after another', () => {
    const columns = ['Left', 'Right'].map((value) => ({
      type: 'column',
      content: [paragraph(value)]
    }))
    expect(write({ type: 'columns', content: columns })).toBe('Left\n\nRight')
  })
  it('writes dates in their ISO format', () => {
    const date = { type: 'date', attrs: { date: '2027-03-31' } }
    expect(write({ type: 'paragraph', content: [text('Due '), date] })).toBe('Due 2027-03-31')
  })
  it('writes cards as links', () => {
    const url = 'https://opencloud.eu/'
    expect(write({ type: 'linkCard', attrs: { url, title: 'Open [Cloud]' } })).toBe(
      '[Open \\[Cloud\\]](https://opencloud.eu/)'
    )
    expect(write({ type: 'linkCard', attrs: { url } })).toBe(`[${url}](${url})`)
  })
  it('reads Markdown', () => {
    const { content } = fromMarkdown('# Title\n\n- one\n- two\n\n**bold** text')
    expect(content.map(({ type }) => type)).toEqual(['heading', 'bulletList', 'paragraph'])
  })
})
