import { mock } from 'vitest-mock-extended'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useFileLinkSuggestions } from '../../../../src/composables/fileLinks/useFileLinkSuggestions'
import { useCreateLinkedNote } from '../../../../src/composables/fileLinks/useCreateLinkedNote'
import { useSearch } from '../../../../src/composables/search'

vi.mock('../../../../src/composables/fileLinks/useCreateLinkedNote', () => ({
  useCreateLinkedNote: vi.fn()
}))
vi.mock('../../../../src/composables/search', () => ({ useSearch: vi.fn() }))
vi.mock('../../../../src/composables/folderLink', () => ({
  useFolderLink: () => ({ getParentFolderName: () => 'Projects' })
}))

describe('useFileLinkSuggestions', () => {
  it('only searches the names', async () => {
    const { getLinkSuggestions, buildSearchTerm, search } = getWrapper([])
    await getLinkSuggestions('plan')
    expect(buildSearchTerm).toHaveBeenCalledWith({ term: 'plan', isTitleOnlySearch: true })
    expect(search.mock.calls[0][0]).toBe('term')
  })
  it('names texts without their format', async () => {
    const { getLinkSuggestions } = getWrapper([
      { id: '1', name: 'Plan.ocnote', extension: 'ocnote' },
      { id: '2', name: 'Plan.pdf', extension: 'pdf' },
      { id: '3', name: 'v1.md', isFolder: true }
    ])
    const suggestions = await getLinkSuggestions('plan')
    expect(suggestions.map(({ label }) => label)).toEqual(['Plan', 'Plan.pdf', 'v1.md'])
    expect(suggestions[1]).toMatchObject({ description: 'Projects' })
    expect(suggestions[1].getLink()).toEqual({ text: 'Plan.pdf', href: 'https://cloud/f/2' })
  })
  it('leaves out the text itself and what has no link', async () => {
    const { getLinkSuggestions } = getWrapper([
      { id: 'own', name: 'Plan.md' },
      { id: '1', name: 'Plan 1.md', privateLink: '' },
      { id: '2', name: 'Plan 2.md' }
    ])
    expect((await getLinkSuggestions('plan')).map(({ id }) => id)).toEqual(['2'])
  })
  it('offers a new note with that name as last one', async () => {
    const { getLinkSuggestions, createLinkedNote } = getWrapper([{ id: '1', name: 'Plans' }], true)
    const suggestions = await getLinkSuggestions('Plan')
    expect(suggestions.map(({ label }) => label)).toEqual(['Plans', 'New note "Plan"'])

    createLinkedNote.mockResolvedValue(
      mock<Resource>({
        name: 'Plan.ocnote',
        extension: 'ocnote',
        isFolder: false,
        privateLink: 'url'
      })
    )
    expect(await suggestions[1].getLink()).toEqual({ text: 'Plan', href: 'url' })
    createLinkedNote.mockResolvedValue(null)
    expect(await suggestions[1].getLink()).toBeNull()
  })
})

function getWrapper(files: Partial<Resource>[], canCreateNote = false) {
  const createLinkedNote = vi.fn()
  vi.mocked(useCreateLinkedNote).mockReturnValue({
    canCreateNote: () => canCreateNote,
    createLinkedNote
  })
  const search = vi.fn().mockResolvedValue({
    values: files.map((file) => ({
      id: file.id,
      data: { isFolder: false, privateLink: `https://cloud/f/${file.id}`, ...file }
    }))
  })
  const buildSearchTerm = vi.fn().mockReturnValue('term')
  vi.mocked(useSearch).mockReturnValue(
    mock<ReturnType<typeof useSearch>>({ search, buildSearchTerm })
  )
  let result: ReturnType<typeof useFileLinkSuggestions>
  getComposableWrapper(() => {
    result = useFileLinkSuggestions({
      space: () => mock<SpaceResource>(),
      resource: () => mock<Resource>({ id: 'own' })
    })
  })
  return { ...result, search, buildSearchTerm, createLinkedNote }
}
