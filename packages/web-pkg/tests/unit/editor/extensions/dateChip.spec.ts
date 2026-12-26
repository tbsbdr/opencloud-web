import { describe, it, expect } from 'vitest'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { DateChip, formatChipDate, today } from '../../../../src/editor/extensions/dateChip'

function editorWith(content: string) {
  return new Editor({ extensions: [StarterKit, DateChip], content, editable: false })
}

describe('dateChip', () => {
  it('gives today as a local yyyy-mm-dd', () => {
    expect(today(new Date(2027, 0, 5, 23, 30))).toBe('2027-01-05')
  })

  it('formats only valid dates', () => {
    expect(formatChipDate('2027-01-05', 'en-US')).toBe('Jan 5, 2027')
    expect(formatChipDate('next week')).toBe('')
  })

  it('reads the stored date and drops anything else', () => {
    const ok = editorWith('<p><time class="oc-date" datetime="2027-01-05">x</time></p>')
    expect(ok.getJSON().content?.[0].content?.[0]).toEqual({
      type: 'date',
      attrs: { date: '2027-01-05' }
    })
    const bad = editorWith('<p><time class="oc-date" datetime="soon">x</time></p>')
    expect(bad.getJSON().content?.[0].content?.[0]).toEqual({ type: 'date', attrs: { date: '' } })
  })

  it('inserts a date followed by a space', () => {
    const editor = new Editor({ extensions: [StarterKit, DateChip], content: '<p></p>' })
    editor.commands.insertDate('2027-02-01')
    expect(editor.getJSON().content?.[0].content).toEqual([
      { type: 'date', attrs: { date: '2027-02-01' } },
      { type: 'text', text: ' ' }
    ])
    expect(editor.getHTML()).toContain('datetime="2027-02-01"')
  })
})
