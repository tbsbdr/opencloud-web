import { getEmbed } from '../../../../src/editor/helpers/embed'

describe('getEmbed', () => {
  it.each([
    ['https://www.youtube.com/watch?v=aB_1-2', 'https://www.youtube-nocookie.com/embed/aB_1-2'],
    ['https://m.youtube.com/watch?t=5&v=abc', 'https://www.youtube-nocookie.com/embed/abc'],
    ['https://youtu.be/abc?t=5', 'https://www.youtube-nocookie.com/embed/abc'],
    ['https://www.youtube.com/shorts/abc', 'https://www.youtube-nocookie.com/embed/abc'],
    ['https://vimeo.com/76979871', 'https://player.vimeo.com/video/76979871'],
    ['https://player.vimeo.com/video/76979871', 'https://player.vimeo.com/video/76979871'],
    [
      'https://www.openstreetmap.org/export/embed.html?bbox=1%2C2',
      'https://www.openstreetmap.org/export/embed.html?bbox=1%2C2'
    ]
  ])('finds the player or map of %s', (address, src) => {
    expect(getEmbed(address).src).toBe(src)
  })
  it.each([
    'https://evil.example/embed/abc',
    'https://youtube.com.evil.example/watch?v=abc',
    'https://www.youtube.com/watch?v=../../x',
    'https://www.youtube.com/',
    'https://vimeo.com/abc',
    'https://www.openstreetmap.org/login',
    'javascript:alert(1)',
    ''
  ])('refuses %s', (address) => {
    expect(getEmbed(address)).toBeNull()
  })
})
