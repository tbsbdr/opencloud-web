import { getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { usePageConversion } from '../../../src/composables/usePageConversion'
import { htmlToDocx } from '../../../src/helpers/docx/htmlToDocx'

function convert(name: string, data: ArrayBuffer) {
  let convertToPage: ReturnType<typeof usePageConversion>['convertToPage']
  getComposableWrapper(() => {
    ;({ convertToPage } = usePageConversion())
  })
  return convertToPage(name, data)
}
const encode = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer
const getTypes = (content: string) =>
  JSON.parse(content).content.map(({ type }: { type: string }) => type)

describe('usePageConversion', () => {
  it('takes the main heading as title', async () => {
    const { title, content } = await convert('a.md', encode('# Plan ä\n\n## Part\n\nText'))
    expect(title).toBe('Plan ä')
    expect(getTypes(content)).toEqual(['heading', 'paragraph'])
  })
  it('takes the file name if there is no main heading', async () => {
    const { title, content } = await convert('My.notes.MD', encode('## Part\n\nText'))
    expect(title).toBe('My.notes')
    expect(getTypes(content)).toEqual(['heading', 'paragraph'])
  })
  it('keeps a heading that a file name can not hold', async () => {
    const { title, content } = await convert('a.md', encode('# Q1/Q2: Why?\n\nText'))
    expect(title).toBe('Q1-Q2- Why-')
    expect(getTypes(content)).toEqual(['heading', 'paragraph'])
  })
  it('converts Word', async () => {
    const docx = await htmlToDocx('Plan', '<p>Text</p><ul><li>One</li></ul>')
    const { title, content } = await convert('a.docx', await docx.arrayBuffer())
    expect(title).toBe('Plan')
    expect(getTypes(content)).toEqual(['paragraph', 'bulletList'])
  })
  it('gives headings the ids that links to a section need', async () => {
    const { content } = await convert('a.md', encode('## One\n\n## Two'))
    const ids = JSON.parse(content).content.map(
      ({ attrs }: { attrs: Record<string, string> }) => attrs['data-toc-id']
    )
    expect(ids).toEqual([expect.any(String), expect.any(String)])
    expect(ids[0]).not.toBe(ids[1])
  })
  it('refuses other formats', async () => {
    await expect(convert('a.zip', encode(''))).rejects.toThrow()
  })
})
