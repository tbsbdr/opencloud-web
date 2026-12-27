import { mock } from 'vitest-mock-extended'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  createPageLocation,
  findIndexFile,
  getPageName,
  isPageFile
} from '../../../src/helpers/pages'

function getFile(name: string, isFolder = false) {
  return mock<Resource>({ name, isFolder })
}

describe('pages', () => {
  it.each(['note.ocnote', 'README.MD', 'offer.docx', 'scan.pdf'])('lists %s', (name) => {
    expect(isPageFile(getFile(name))).toBe(true)
  })
  it.each(['photo.jpg', '_index.ocnote', '_index.md', '.pages.json'])('leaves out %s', (name) => {
    expect(isPageFile(getFile(name))).toBe(false)
  })
  it('leaves out folders that are called like a document', () => {
    expect(isPageFile(getFile('archive.md', true))).toBe(false)
  })
  it('prefers a note as the page of a folder', () => {
    const note = getFile('_index.ocnote')
    expect(findIndexFile([getFile('a.md'), getFile('_index.md'), note])).toBe(note)
  })

  describe('location', () => {
    const space = mock<SpaceResource>({
      driveAlias: 'personal/admin',
      getDriveAliasAndItem: ({ path }: Resource) => `personal/admin${path}`
    })
    const page = { path: '/wiki/a.md', name: 'a.md', fileId: 'a', parentFolderId: 'wiki' }

    it('opens a file in its folder', () => {
      const { params, query } = createPageLocation(space, page as Resource)
      expect(params.driveAliasAndItem).toBe('personal/admin/wiki')
      expect(query.pageId).toBe('a')
    })
    it('opens the folder for an index file', () => {
      const index = { ...page, path: '/wiki/_index.md', name: '_index.md' }
      expect(createPageLocation(space, index as Resource).query).not.toHaveProperty('pageId')
    })
  })
})

describe('getPageName', () => {
  it.each([
    { resource: { name: 'a.b.ocnote', extension: 'ocnote' }, expected: 'a.b' },
    { resource: { name: 'a.pdf', extension: 'pdf' }, expected: 'a.pdf' },
    { resource: { name: 'v1.md', isFolder: true }, expected: 'v1.md' }
  ])('names $resource.name $expected', ({ resource, expected }) => {
    expect(getPageName(resource as Resource)).toBe(expected)
  })
})
