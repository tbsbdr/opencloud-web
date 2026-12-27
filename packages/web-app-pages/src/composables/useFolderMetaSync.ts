import { unref } from 'vue'
import { dirname } from '@opencloud-eu/web-client'
import {
  eventBus,
  getSucceededTransfers,
  type TransferFinishedEvent,
  transferFinishedEventTopic,
  TransferType
} from '@opencloud-eu/web-pkg'
import { useFolderMeta } from './useFolderMeta'
import { usePagesMode } from './usePagesMode'

/** Lets the icons of pages follow when the user moves them in the files app, also when undoing. */
export function useFolderMetaSync() {
  const { moveMeta } = useFolderMeta()
  const { isAvailable } = usePagesMode()

  async function moveIcons({ transferData, successful }: TransferFinishedEvent) {
    const moves = getSucceededTransfers(transferData, successful).filter(
      ({ transferType, sourceSpace, targetSpace, resource, path }) =>
        transferType === TransferType.MOVE &&
        sourceSpace.id === targetSpace.id &&
        dirname(resource.path) !== dirname(path)
    )
    const groups = Map.groupBy(moves, ({ resource, path }) =>
      JSON.stringify([dirname(resource.path) || '/', dirname(path) || '/'])
    )
    // one after the other, they can concern the same folders
    for (const [folders, transfers] of groups) {
      const [sourcePath, targetPath] = JSON.parse(folders)
      const fileIds = transfers.map(({ resource }) => resource.fileId)
      try {
        await moveMeta(transfers[0].sourceSpace, sourcePath, targetPath, fileIds)
      } catch (error) {
        // the files themselves are where they should be
        console.error(error)
      }
    }
  }

  // an undo has to wait for the move it takes back
  let queue = Promise.resolve()
  eventBus.subscribe(transferFinishedEventTopic, (event: TransferFinishedEvent) => {
    if (unref(isAvailable)) {
      queue = queue.then(() => moveIcons(event))
    }
  })
}
