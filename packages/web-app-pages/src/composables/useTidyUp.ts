import { useGettext } from 'vue3-gettext'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useClientService, useMessages } from '@opencloud-eu/web-pkg'
import { folderMetaFileName } from '../helpers/folderMeta'
import { getFileById } from '../helpers/fileById'
import type { TidyUpChange } from '../helpers/tidyUp'
import { useFolderMeta } from './useFolderMeta'
import { useMovePage } from './useMovePage'
import { getFolderPath, usePageFiles } from './usePageFiles'

interface Move {
  /** the file where it was */
  from: Resource
  /** the file where it is */
  to: Resource
}

/** Moves and renames files as planned, and takes all of it back at once. */
export function useTidyUp() {
  const { $gettext, $ngettext } = useGettext()
  const { webdav } = useClientService()
  const { showErrorMessage } = useMessages()
  const { moveMeta } = useFolderMeta()
  const { getFolderOf, moveToFolder, showResult } = useMovePage()
  const { hideResource, showResource } = usePageFiles()

  async function move(space: SpaceResource, from: Resource, folder: Resource, name: string) {
    const to = await moveToFolder(space, from, folder, name)
    if (!to) {
      throw new Error($gettext('The open page could not be saved.'))
    }
    return { from, to }
  }

  /** What fails stays where it is, the user gets to know how many. */
  async function applyChanges(space: SpaceResource, changes: TidyUpChange[]) {
    const created = new Map<string, Promise<Resource>>()
    // only once one of its files is on the way
    function getFolder({ folder, folderPath }: TidyUpChange) {
      if (folder) {
        return folder
      }
      if (!created.has(folderPath)) {
        const creation = webdav.createFolder(space, { path: folderPath }).then((newFolder) => {
          showResource(space, newFolder)
          return newFolder
        })
        created.set(folderPath, creation)
      }
      return created.get(folderPath)
    }

    const moves: Move[] = []
    const errors: Error[] = []
    // one after the other, two can get the same name
    for (const change of changes) {
      try {
        moves.push(await move(space, change.resource, await getFolder(change), change.name))
      } catch (error) {
        console.error(error)
        errors.push(error)
      }
    }
    if (errors.length) {
      showErrorMessage({
        title: $ngettext(
          '%{count} file could not be changed',
          '%{count} files could not be changed',
          errors.length,
          { count: `${errors.length}` }
        ),
        errors
      })
    }
    const newFolders = (await Promise.allSettled(created.values()))
      .filter((result) => result.status === 'fulfilled')
      .map(({ value }) => value)
    if (moves.length) {
      showResult(
        $ngettext('%{count} file is tidied up', '%{count} files are tidied up', moves.length, {
          count: `${moves.length}`
        }),
        () => undo(space, moves, newFolders)
      )
    }
  }

  async function undo(space: SpaceResource, moves: Move[], newFolders: Resource[]) {
    const errors: Error[] = []
    for (const { from, to } of moves.toReversed()) {
      try {
        // it could be somewhere else meanwhile
        const current = await getFileById(webdav, space, to.fileId)
        await move(space, current, getFolderOf(from), from.name)
        // they follow on their own, but the folder must not go before they did
        await moveMeta(space, getFolderPath(current), getFolderPath(from), [from.fileId])
      } catch (error) {
        console.error(error)
        errors.push(error)
      }
    }
    for (const folder of newFolders) {
      await removeIfEmpty(space, folder)
    }
    if (errors.length) {
      throw new AggregateError(errors, errors[0].message)
    }
  }

  // somebody could have put something in it meanwhile
  async function removeIfEmpty(space: SpaceResource, folder: Resource) {
    try {
      const { children } = await webdav.listFiles(space, { path: folder.path })
      if (children.every(({ name }) => name === folderMetaFileName)) {
        await webdav.deleteFile(space, folder)
        hideResource(folder)
      }
    } catch (error) {
      // an empty folder that stays does no harm
      console.error(error)
    }
  }

  return { applyChanges }
}
