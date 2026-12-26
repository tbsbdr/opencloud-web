import { describe, it, expect } from 'vitest'
import StarterKit from '@tiptap/starter-kit'
import { createMarkdownConverter } from '../../../src/editor/markdownConverter'
import { LayoutBlocks } from '../../../src/editor/extensions/layoutBlocks'
import { MediaBlocks } from '../../../src/editor/extensions/mediaBlocks'
import { DateChip } from '../../../src/editor/extensions/dateChip'

const { toMarkdown, fromMarkdown } = createMarkdownConverter([
  StarterKit,
  ...LayoutBlocks,
  ...MediaBlocks,
  DateChip
])
const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })

describe('createMarkdownConverter', () => {
  it('writes page blocks as their closest Markdown', () => {
    const md = toMarkdown({
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Rules' }] },
        { type: 'callout', attrs: { variant: 'info' }, content: [p('Mind the date')] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Due ' },
            { type: 'date', attrs: { date: '2027-03-31' } }
          ]
        },
        {
          type: 'fileCard',
          attrs: { name: 'Plan [v2].pdf', href: 'https://cloud.example/f/1' }
        },
        { type: 'linkCard', attrs: { url: 'javascript:alert(1)' } },
        {
          type: 'columns',
          content: [
            { type: 'column', content: [p('Left')] },
            { type: 'column', content: [p('Right')] }
          ]
        }
      ]
    })
    expect(md).toContain('## Rules')
    expect(md).toContain('> Mind the date')
    expect(md).toContain('Due 2027-03-31')
    expect(md).toContain('[Plan \\[v2\\].pdf](https://cloud.example/f/1)')
    expect(md).not.toContain('javascript')
    expect(md).toMatch(/Left\s+Right/)
  })

  it('reads Markdown into the page schema', () => {
    const doc = fromMarkdown('# Title\n\n- one\n- two\n\n**bold** text')
    expect(doc.content?.map((n) => n.type)).toEqual(['heading', 'bulletList', 'paragraph'])
  })
})
