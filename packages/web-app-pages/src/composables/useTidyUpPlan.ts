import PQueue from 'p-queue'
import { useGettext } from 'vue3-gettext'
import { basename, type Resource, type SpaceResource, urlJoin } from '@opencloud-eu/web-client'
import { isUntitled } from '../helpers/newPages'
import { isPageFile, isTextPageName } from '../helpers/pages'
import { normalizePath } from '../helpers/path'
import {
  createFoldersMessages,
  createSortMessages,
  haveCommonWord,
  type NamedText,
  parseFolderChoice,
  parseNewFolders,
  type TidyUpChange
} from '../helpers/tidyUp'
import { useAi } from './useAi'
import { useMovePage } from './useMovePage'
import { getFolderPath } from './usePageFiles'
import { usePageSuggestions } from './usePageSuggestions'
import { usePlaces } from './usePlaces'

// every file is a request, more would take too long to wait for
const maxFiles = 100
const maxTextSize = 1024 * 1024
const readConcurrency = 4
// a local model answers one after the other anyway
const chatConcurrency = 3

export interface TidyUpPlan {
  changes: TidyUpChange[]
  /** how many files were looked at */
  checkedCount: number
  /** how many there are */
  totalCount: number
  /** false if there are too many folders to look into all of them */
  isComplete: boolean
}

type Target = Pick<TidyUpChange, 'folderPath' | 'folder'>
type Move = Omit<TidyUpChange, 'becomesShared'>

/** Works out how to sort the documents below a folder into its subfolders. Changes nothing. */
export function useTidyUpPlan() {
  const { $gettext } = useGettext()
  const { chat } = useAi()
  const { canMove } = useMovePage()
  const { canWriteIn, listTree } = usePlaces()
  const { readText, suggestTitle } = usePageSuggestions()

  // without its text a page gets sorted by its name, like all other formats
  async function getText(space: SpaceResource, file: Resource) {
    if (!isTextPageName(file.name) || Number(file.size) > maxTextSize) {
      return ''
    }
    try {
      return await readText(space, file)
    } catch (error) {
      console.error(error)
      return ''
    }
  }

  async function findNewFolders(files: NamedText[], existingNames: string[]) {
    // one file is no reason for a folder
    if (files.length < 2) {
      return []
    }
    const { system, user } = createFoldersMessages(files)
    return parseNewFolders(await chat(system, user), existingNames)
  }

  async function findTarget(file: NamedText, rootPath: string, targets: Target[]) {
    if (!targets.length) {
      return null
    }
    const names = targets.map(({ folderPath }) =>
      normalizePath(folderPath).slice(normalizePath(rootPath).length).replace(/^\//, '')
    )
    const { system, user } = createSortMessages(file, names)
    return targets[parseFolderChoice(await chat(system, user), names.length)] ?? null
  }

  // people chose the other names
  async function findName(space: SpaceResource, file: Resource, text: string) {
    if (!text || !isUntitled(file, ['Untitled', $gettext('Untitled')])) {
      return file.name
    }
    try {
      return `${await suggestTitle(space, file, text)}.${file.extension}`
    } catch (error) {
      // it still can get a place
      console.error(error)
      return file.name
    }
  }

  // a new folder for a single file isn't worth it. without a similar one the file stays, small
  // models would rather press it into any of the others.
  function dropSmallFolders(changes: Move[], targets: Target[], own: Map<string, Resource>) {
    const isTooSmall = ({ folder, folderPath }: Target) =>
      !folder && changes.filter((change) => change.folderPath === folderPath).length < 2
    const keptTargets = targets.filter((target) => !isTooSmall(target))
    return changes.map((change) => {
      if (!isTooSmall(change)) {
        return change
      }
      const target = keptTargets.find(({ folderPath }) =>
        haveCommonWord(basename(folderPath), basename(change.folderPath))
      )
      const folderPath = getFolderPath(change.resource)
      const { folder } = target ?? { folder: own.get(normalizePath(folderPath)) }
      return { ...change, folder, folderPath: target?.folderPath ?? folderPath }
    })
  }

  /** Throws if the folder can't be read, if the AI service doesn't answer, or if it is aborted. */
  async function createPlan(
    space: SpaceResource,
    rootPath: string,
    {
      signal,
      onProgress
    }: { signal: AbortSignal; onProgress: (doneCount: number, count: number) => void }
  ): Promise<TidyUpPlan> {
    const { listings, isComplete } = await listTree([{ space, path: rootPath }])
    const [root, ...others] = listings
    if (!root) {
      throw new Error($gettext('The folder can not be read'))
    }
    const all = listings
      .flatMap(({ children }) => children)
      .filter((file) => isPageFile(file) && !file.name.startsWith('.') && canMove(file))
    const files = all.slice(0, maxFiles)
    onProgress(0, files.length)

    const readQueue = new PQueue({ concurrency: readConcurrency })
    const texts = await Promise.all(
      files.map((file) => readQueue.add(() => getText(space, file), { signal }))
    )
    const folders = new Map(listings.map(({ folder }) => [normalizePath(folder.path), folder]))
    // also in a team space, a folder can be shared with more people than the others
    const sharedPaths = listings
      .filter(({ folder }) => folder.shareTypes?.length)
      .map(({ folder }) => normalizePath(folder.path))
    const getShares = (folder: Resource | null) => {
      // a new folder is right below the first one
      const path = normalizePath((folder ?? root.folder).path)
      return sharedPaths.filter((shared) => `${path}/`.startsWith(`${shared}/`))
    }
    function becomesShared({ folder, resource }: Move) {
      const ownShares = getShares(getOwnFolder(resource))
      return getShares(folder).some((shared) => !ownShares.includes(shared))
    }
    const getOwnFolder = (file: Resource) => folders.get(normalizePath(getFolderPath(file)))

    // only files nobody sorted yet need new folders
    const unsorted = files
      .map((file, index) => ({ file, name: file.name, text: texts[index] }))
      .filter(({ file }) => getOwnFolder(file) === root.folder)
    const existingNames = root.children.map(({ name }) => name)
    const newNames = canWriteIn(root.folder) ? await findNewFolders(unsorted, existingNames) : []
    signal.throwIfAborted()
    const targets: Target[] = [
      ...others
        .filter(({ folder }) => canWriteIn(folder))
        .map(({ folder }) => ({ folder, folderPath: folder.path })),
      ...newNames.map((name): Target => ({ folder: null, folderPath: urlJoin(rootPath, name) }))
    ]

    let doneCount = 0
    const chatQueue = new PQueue({ concurrency: chatConcurrency })
    async function findChange(resource: Resource, text: string): Promise<Move> {
      const [target, name] = await Promise.all([
        findTarget({ name: resource.name, text }, rootPath, targets),
        findName(space, resource, text)
      ])
      onProgress(++doneCount, files.length)
      const ownTarget = { folder: getOwnFolder(resource), folderPath: getFolderPath(resource) }
      return { resource, name, ...(target ?? ownTarget) }
    }
    try {
      const found = await Promise.all(
        files.map((file, index) => chatQueue.add(() => findChange(file, texts[index]), { signal }))
      )
      const changes = dropSmallFolders(found, targets, folders)
        .filter(
          ({ resource, name, folder }) =>
            name !== resource.name || folder !== getOwnFolder(resource)
        )
        .map((change) => ({
          ...change,
          becomesShared: becomesShared(change)
        }))
      return { changes, checkedCount: files.length, totalCount: all.length, isComplete }
    } finally {
      // nobody waits for the others anymore if one failed
      chatQueue.clear()
    }
  }

  return { createPlan }
}
