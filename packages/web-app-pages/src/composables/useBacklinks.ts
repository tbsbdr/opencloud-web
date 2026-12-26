import { computed, ref, unref, watch } from 'vue'
import { dirname, extractParentFolderName, type Resource } from '@opencloud-eu/web-client'
import { useCapabilityStore, useGetMatchingSpace, useSearch } from '@opencloud-eu/web-pkg'
import { isIndexFile, isTextPageName } from '../helpers/pages'

const maxPages = 50

/**
 * The part of a file id that is enough to find a link to it. The search splits texts into words,
 * and in a link the first part of the id sticks to the encoded "!" in front of it.
 */
function getSearchableId(fileId: string) {
  const [, id = ''] = fileId.split('!')
  return id.split('-').slice(1).join('-')
}

/** The folder of an index file, that is what the user knows as page. */
function getFolder(index: Resource, name: string): Resource {
  return {
    ...index,
    id: index.parentFolderId,
    fileId: index.parentFolderId,
    name,
    path: dirname(index.path),
    isFolder: true,
    type: 'folder',
    extension: ''
  }
}

/** Finds the pages that link to a page, in all spaces and shares of the user. */
export function useBacklinks({ targetIds }: { targetIds: () => string[] }) {
  const capabilityStore = useCapabilityStore()
  const { getMatchingSpace } = useGetMatchingSpace()
  const { search } = useSearch()

  const pages = ref<Resource[]>([])

  // without full text search the server doesn't know what is in the pages
  const searchTerm = computed(() =>
    capabilityStore.searchContent?.enabled
      ? targetIds()
          .map(getSearchableId)
          .filter(Boolean)
          .map((id) => `content:"${id}"`)
          .join(' OR ')
      : ''
  )

  function isOtherPage({ id, name, isFolder }: Resource) {
    return !isFolder && isTextPageName(name) && !name.startsWith('.') && !targetIds().includes(id)
  }

  watch(
    searchTerm,
    async (term, _old, onCleanup) => {
      let isOutdated = false
      onCleanup(() => {
        isOutdated = true
      })
      pages.value = []
      if (!term) {
        return
      }
      try {
        const { values } = await search(term, maxPages)
        if (!isOutdated) {
          pages.value = values.map(({ data }) => data as Resource).filter(isOtherPage)
        }
      } catch (error) {
        // a newer search cancels this one
        if (!isOutdated) {
          console.error(error)
        }
      }
    },
    { immediate: true }
  )

  const links = computed(() =>
    unref(pages).map((page) => {
      const space = getMatchingSpace(page)
      const resource = isIndexFile(page)
        ? getFolder(page, extractParentFolderName(page) || space.name)
        : page
      return { space, resource }
    })
  )

  return { links }
}
