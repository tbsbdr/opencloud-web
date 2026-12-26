import { describe, expect, it } from 'vitest'
import { previewKind } from '../../../src/composables/fileCardView'

describe('previewKind', () => {
  it('picks the inline preview by type, falls back to thumbnails', () => {
    expect(previewKind('application/pdf', 'a.pdf')).toBe('pdf')
    expect(previewKind('', 'a.PDF')).toBe('pdf')
    expect(previewKind('video/mp4', 'a.mp4')).toBe('video')
    expect(previewKind('audio/mpeg', 'a.mp3')).toBe('audio')
    expect(previewKind('image/png', 'a.png')).toBe('image')
    expect(previewKind('', 'Budget.XLSX')).toBe('sheet')
    expect(
      previewKind(
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'a.docx'
      )
    ).toBe('thumbnail')
  })
})
