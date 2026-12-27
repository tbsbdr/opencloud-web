import cloneDeep from 'lodash-es/cloneDeep'
import { ref, unref } from 'vue'
import { SpaceResource, urlJoin } from '@opencloud-eu/web-client'
import { FolderMeta, folderMetaFileName, parseFolderMeta } from '../helpers/folderMeta'
import { normalizePath } from '../helpers/path'
import { useJsonFile } from './useJsonFile'

const emptyMeta: Readonly<FolderMeta> = Object.freeze({ order: [], pages: {} })

// shared by everything that shows pages, by space and folder
const metas = ref<Record<string, FolderMeta>>({})
// the changes of a folder get written one after the other
const writes = new Map<string, Promise<unknown>>()

function getKey(spaceId: string, path: string) {
  return `${spaceId}:${normalizePath(path)}`
}

/** The manual order and the icons of the pages in a folder. This is the only place that knows them. */
export function useFolderMeta() {
  const { readJson, changeJson } = useJsonFile()

  /** What is known about a folder, empty before it got loaded. Reactive. */
  function getMeta(spaceId: string, path: string): Readonly<FolderMeta> {
    return unref(metas)[getKey(spaceId, path)] ?? emptyMeta
  }

  function getFile(space: SpaceResource, path: string) {
    return {
      space,
      path: urlJoin(path, folderMetaFileName),
      parse: parseFolderMeta,
      createEmpty: () => cloneDeep(emptyMeta) as FolderMeta
    }
  }

  /** Never throws, a file that can't be read only costs order and icons. */
  async function loadMeta(
    space: SpaceResource,
    path: string,
    { exists = true, signal }: { exists?: boolean; signal?: AbortSignal } = {}
  ) {
    const key = getKey(space.id, path)
    let meta: FolderMeta = cloneDeep(emptyMeta)
    if (exists) {
      try {
        meta = (await readJson(getFile(space, path), { signal })).data
      } catch (error) {
        if (signal?.aborted) {
          return
        }
        console.error(error)
      }
    }
    // a change that is about to be written is newer
    if (!writes.has(key)) {
      metas.value[key] = meta
    }
  }

  /** Shows a change right away and stores it. `change` can get called more than once. */
  async function updateMeta(
    space: SpaceResource,
    path: string,
    change: (meta: FolderMeta) => void
  ) {
    const key = getKey(space.id, path)
    const preview = cloneDeep(getMeta(space.id, path)) as FolderMeta
    change(preview)
    metas.value[key] = preview

    const previous = writes.get(key) ?? Promise.resolve()
    const write = previous
      .catch((): void => undefined)
      .then(() => changeJson(getFile(space, path), change))
    writes.set(key, write)
    const isLast = () => writes.get(key) === write
    try {
      const stored = await write
      if (isLast()) {
        writes.delete(key)
        metas.value[key] = stored
      }
    } catch (error) {
      if (isLast()) {
        writes.delete(key)
        await loadMeta(space, path)
      }
      throw error
    }
  }

  /**
   * Lets the icons follow pages that moved to another folder. Their place in the order stays, for
   * the case that they come back.
   */
  async function moveMeta(
    space: SpaceResource,
    sourcePath: string,
    targetPath: string,
    fileIds: string[]
  ) {
    const {
      data: { pages }
    } = await readJson(getFile(space, sourcePath))
    const movedIds = fileIds.filter((id) => pages[id])
    if (!movedIds.length) {
      return
    }
    await updateMeta(space, targetPath, (meta) => {
      movedIds.forEach((id) => (meta.pages[id] = pages[id]))
    })
    // last, so nothing is lost if the first one fails
    await updateMeta(space, sourcePath, (meta) => {
      movedIds.forEach((id) => delete meta.pages[id])
    })
  }

  return { getMeta, loadMeta, updateMeta, moveMeta }
}
