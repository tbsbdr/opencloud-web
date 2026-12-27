import { unref } from 'vue'
import { useJsonFile, useSpacesStore } from '@opencloud-eu/web-pkg'
import {
  maxOpenedEntries,
  mergeRecentEntries,
  parseRecentFile,
  RecentEntry,
  recentFilePath
} from '../../helpers/recent'

/** What the user opened, in a hidden file of their personal space. */
export function useRecentFile() {
  const spacesStore = useSpacesStore()
  const { readJson, changeJson } = useJsonFile()

  function getFile() {
    const space = unref(spacesStore.personalSpace)
    return (
      space && {
        space,
        path: recentFilePath,
        parse: parseRecentFile,
        createEmpty: () => ({ opened: [] as RecentEntry[] })
      }
    )
  }

  async function readOpened(signal?: AbortSignal): Promise<RecentEntry[]> {
    const file = getFile()
    return file ? (await readJson(file, { signal })).data.opened : []
  }

  /** Other devices write to the file as well, their entries stay. */
  async function addOpened(entries: RecentEntry[]) {
    const file = getFile()
    if (file) {
      await changeJson(file, (data) => {
        data.opened = mergeRecentEntries([...entries, ...data.opened]).slice(0, maxOpenedEntries)
      })
    }
  }

  return { readOpened, addOpened }
}
