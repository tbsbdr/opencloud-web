import { useGettext } from 'vue3-gettext'
import {
  extractNameWithoutExtension,
  type Resource,
  type SpaceResource
} from '@opencloud-eu/web-client'
import { useFolderLink } from '../folderLink'
import { useSearch } from '../search'
import type { LinkSuggestion } from '../../editor/types'
import { useCreateLinkedNote } from './useCreateLinkedNote'

const maxSuggestions = 8
const textExtensions = ['ocnote', 'md', 'markdown']

/**
 * Finds files and folders a text can link to. The links contain the id, so they still work when
 * somebody renames or moves the file.
 */
export function useFileLinkSuggestions({
  space,
  resource
}: {
  space: () => SpaceResource
  resource: () => Resource
}) {
  const { $gettext } = useGettext()
  const { canCreateNote, createLinkedNote } = useCreateLinkedNote({ space, resource })
  const { search, buildSearchTerm } = useSearch()
  const { getParentFolderName } = useFolderLink()

  // the format of a text is of no interest to who reads the link
  function getLabel(file: Resource) {
    return !file.isFolder && textExtensions.includes(file.extension?.toLowerCase())
      ? extractNameWithoutExtension(file)
      : file.name
  }

  function getNewNote(name: string): LinkSuggestion {
    return {
      id: 'new',
      label: $gettext('New note "%{name}"', { name }),
      description: $gettext('Next to this file'),
      async getLink() {
        const note = await createLinkedNote(name)
        return note && { text: getLabel(note), href: note.privateLink }
      }
    }
  }

  async function findFiles(query: string): Promise<LinkSuggestion[]> {
    const term = buildSearchTerm({ term: query, isTitleOnlySearch: true })
    // one more, the text itself can be among them
    const { values } = await search(term, maxSuggestions + 1)
    return values
      .map(({ data }) => data as Resource)
      .filter(({ id, privateLink }) => privateLink && id !== resource().id)
      .slice(0, maxSuggestions)
      .map((file) => ({
        id: file.id,
        label: getLabel(file),
        description: getParentFolderName(file),
        getLink: () => ({ text: getLabel(file), href: file.privateLink }),
        resource: file
      }))
  }

  async function getLinkSuggestions(query: string): Promise<LinkSuggestion[]> {
    const files = await findFiles(query)
    return canCreateNote() ? [...files, getNewNote(query)] : files
  }

  return { getLinkSuggestions }
}
