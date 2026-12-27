import { getCoverStyle, getPageProperties } from '../../../src/helpers/pageProperties'

describe('getPageProperties', () => {
  it('only takes what it knows', () => {
    const website = { hideUpdated: true }
    expect(getPageProperties({ icon: '🚀', cover: 'color:#cfe6f1', website, other: 1 })).toEqual({
      icon: '🚀',
      cover: 'color:#cfe6f1',
      website
    })
    expect(getPageProperties({ icon: {}, cover: 1, website: 'x' })).toEqual({})
  })
})

describe('getCoverStyle', () => {
  it('shows a color or an image', () => {
    expect(getCoverStyle('color:#cfe6f1')).toEqual({ backgroundColor: '#cfe6f1' })
    expect(getCoverStyle('data:image/webp;base64,AbC+/9==')).toEqual({
      backgroundImage: 'url("data:image/webp;base64,AbC+/9==")'
    })
  })
  it.each([
    '',
    undefined,
    'color:red',
    'color:url(https://example.org/x.png)',
    'https://example.org/x.png',
    'data:image/png;base64,AA"), url("https://example.org/x.png',
    'data:text/html;base64,AAAA'
  ])('takes nothing else, e.g. %s', (cover) => {
    expect(getCoverStyle(cover)).toBeNull()
  })
})
