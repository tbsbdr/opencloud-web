import { describe, expect, it } from 'vitest'
import { embedSrc, safeUrl } from '../../../../src/editor/extensions/mediaBlocks'

describe('embedSrc', () => {
  it('turns allowed video links into privacy-friendly player urls', () => {
    expect(embedSrc('https://www.youtube.com/watch?v=abc123')).toBe(
      'https://www.youtube-nocookie.com/embed/abc123'
    )
    expect(embedSrc('https://youtu.be/abc123')).toBe(
      'https://www.youtube-nocookie.com/embed/abc123'
    )
    expect(embedSrc('https://vimeo.com/76979871')).toBe('https://player.vimeo.com/video/76979871')
  })
  it('refuses everything else', () => {
    expect(embedSrc('https://evil.example/embed')).toBeNull()
    expect(embedSrc('javascript:alert(1)')).toBeNull()
    expect(embedSrc('https://vimeo.com/abc')).toBeNull()
    expect(embedSrc('not a url')).toBeNull()
  })
})

describe('safeUrl', () => {
  it('lets web addresses through and blanks everything else', () => {
    expect(safeUrl('https://cloud.example/f/a$b!c')).toBe('https://cloud.example/f/a$b!c')
    expect(safeUrl('http://example.org')).toBe('http://example.org/')
    expect(safeUrl('javascript:alert(1)')).toBe('')
    expect(safeUrl('data:text/html,<script>')).toBe('')
    expect(safeUrl(null)).toBe('')
  })
})
