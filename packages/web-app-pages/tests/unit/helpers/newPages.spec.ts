import type { Resource } from '@opencloud-eu/web-client'
import { addNewPage, getNewPages, isUntitled, removeNewPage } from '../../../src/helpers/newPages'

const page = { fileId: 'a', spaceId: 's' }

describe('newPages', () => {
  beforeEach(() => localStorage.clear())

  it('remembers pages by account', () => {
    addNewPage('1', page)
    addNewPage('1', page)
    expect(getNewPages('1')).toEqual([page])
    expect(getNewPages('2')).toEqual([])
    removeNewPage('1', 'a')
    expect(getNewPages('1')).toEqual([])
  })
  it('forgets the oldest ones', () => {
    for (let index = 0; index < 51; index++) {
      addNewPage('1', { fileId: `${index}`, spaceId: 's' })
    }
    expect(getNewPages('1')).toHaveLength(50)
    expect(getNewPages('1')[0].fileId).toBe('1')
  })
  it.each(['{', '{}', 'null'])('starts over with "%s" in the storage', (value) => {
    localStorage.setItem('oc_pagesNew_1', value)
    expect(getNewPages('1')).toEqual([])
  })
  it.each([
    ['Untitled.ocnote', true],
    ['untitled (12).ocnote', true],
    ['Neue Datei.md', true],
    ['Untitled plan.ocnote', false],
    ['Plan (2).ocnote', false]
  ])('knows if %s has no name yet: %s', (name, expected) => {
    const resource = { name, extension: name.split('.').pop() } as Resource
    expect(isUntitled(resource, ['Untitled', 'Neue Datei'])).toBe(expected)
  })
})
