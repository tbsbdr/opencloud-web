import { computed, onBeforeUnmount, shallowRef, unref, watch } from 'vue'
import { dirname, Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  eventBus,
  type TransferFinishedEvent,
  transferFinishedEventTopic,
  useClientService
} from '@opencloud-eu/web-pkg'
import { folderMetaFileName, sortPages } from '../helpers/folderMeta'
import { isListedInFolder } from '../helpers/pages'
import { normalizePath } from '../helpers/path'
import { useFolderMeta } from './useFolderMeta'

/** The files of a folder in their manual order. Follows moves. */
export function useFolderFiles({
  space,
  folder,
  known = () => undefined,
  isEnabled
}: {
  space: () => SpaceResource
  folder: () => Resource
  /** the contents if somebody else keeps them up to date, e.g. those of the open folder */
  known?: () => Resource[] | undefined
  isEnabled: () => boolean
}) {
  const { webdav } = useClientService()
  const { getMeta, loadMeta } = useFolderMeta()

  const children = shallowRef<Resource[]>([])
  const hasFailed = shallowRef(false)
  const version = shallowRef(0)

  watch(
    [() => space().id, () => folder().path, isEnabled, version],
    async (_new, _old, onCleanup) => {
      if (!isEnabled() || known()) {
        return
      }
      const controller = new AbortController()
      onCleanup(() => controller.abort())
      const { signal } = controller
      const { path } = folder()
      try {
        const listing = await webdav.listFiles(space(), { path }, { signal })
        const exists = listing.children.some(({ name }) => name === folderMetaFileName)
        await loadMeta(space(), path, { exists, signal })
        if (!signal.aborted) {
          children.value = listing.children
          hasFailed.value = false
        }
      } catch (error) {
        if (!signal.aborted) {
          console.error(error)
          hasFailed.value = true
        }
      }
    },
    { immediate: true }
  )

  function isFolder(path: string) {
    return normalizePath(path) === normalizePath(folder().path)
  }
  const token = eventBus.subscribe(
    transferFinishedEventTopic,
    ({ transferData }: TransferFinishedEvent) => {
      const isConcerned = transferData.some(
        ({ sourceSpace, targetSpace, resource, targetFolder }) =>
          (sourceSpace.id === space().id && isFolder(dirname(resource.path))) ||
          (targetSpace.id === space().id && isFolder(targetFolder.path))
      )
      if (isConcerned) {
        version.value++
      }
    }
  )
  onBeforeUnmount(() => eventBus.unsubscribe(transferFinishedEventTopic, token))

  const meta = computed(() => getMeta(space().id, folder().path))
  const files = computed(() =>
    sortPages(
      (known() ?? unref(children)).filter((child) => !child.isFolder && isListedInFolder(child)),
      unref(meta).order
    )
  )

  return { files, meta, hasFailed }
}
