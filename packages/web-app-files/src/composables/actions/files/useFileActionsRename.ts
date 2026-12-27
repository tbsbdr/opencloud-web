import { computed } from 'vue'
import { useGettext } from 'vue3-gettext'
import {
  extractNameWithoutExtension,
  isIncomingShareResource,
  isProjectSpaceResource,
  isTrashResource,
  Resource,
  dirname
} from '@opencloud-eu/web-client'
import {
  FileAction,
  FileActionOptions,
  isSameResource,
  useAbility,
  useCapabilityStore,
  useClientService,
  useIsResourceNameValid,
  useModals,
  useResourcesStore,
  useRenameResource,
  useUserStore
} from '@opencloud-eu/web-pkg'

export const useFileActionsRename = () => {
  const capabilityStore = useCapabilityStore()
  const { $gettext } = useGettext()
  const clientService = useClientService()
  const { dispatchModal } = useModals()
  const userStore = useUserStore()
  const ability = useAbility()

  const resourcesStore = useResourcesStore()
  const { isFileNameValid } = useIsResourceNameValid()
  const { renameResource } = useRenameResource()

  const handler = async ({ space, resources }: FileActionOptions) => {
    const currentFolder = resourcesStore.currentFolder
    let parentResources: Resource[]
    if (isSameResource(resources[0], currentFolder)) {
      const parentPath = dirname(currentFolder.path)
      parentResources = (await clientService.webdav.listFiles(space, { path: parentPath })).children
    }

    const areFileExtensionsShown = resourcesStore.areFileExtensionsShown
    // dot-files are always shown with their full name, the file list never splits off an extension
    const isDotFile = resources[0].name.startsWith('.')
    const isExtensionHidden =
      !areFileExtensionsShown && !resources[0].isFolder && !!resources[0].extension && !isDotFile
    function withExtension(name: string) {
      return isExtensionHidden ? `${name}.${resources[0].extension}` : name
    }
    const onConfirm = async (newName: string) => {
      await renameResource(space, resources[0], withExtension(newName))
    }
    const checkName = (newName: string, setError: (error: string) => void) => {
      newName = withExtension(newName)
      const { isValid, error } = isFileNameValid(resources[0], newName, parentResources, space)
      setError(isValid ? null : error)
    }
    const nameWithoutExtension = extractNameWithoutExtension(resources[0])
    const displayedName = isExtensionHidden ? nameWithoutExtension : resources[0].name

    const title = resources[0].isFolder
      ? $gettext('Rename folder »%{name}«', { name: displayedName })
      : $gettext('Rename file »%{name}«', { name: displayedName })

    const inputSelectionRange =
      resources[0].isFolder || isExtensionHidden
        ? null
        : ([0, (nameWithoutExtension || resources[0].name).length] as [number, number])

    dispatchModal({
      title,
      confirmText: $gettext('Rename'),
      hasInput: true,
      inputValue: displayedName,
      inputSelectionRange,
      inputLabel: resources[0].isFolder ? $gettext('Folder name') : $gettext('File name'),
      inputRequiredMark: true,
      onConfirm,
      onInput: checkName
    })
  }

  const actions = computed((): FileAction[] => [
    {
      name: 'rename',
      icon: 'pencil',
      label: () => {
        return $gettext('Rename')
      },
      handler,
      isVisible: ({ resources }) => {
        if (resources.length !== 1) {
          return false
        }
        if (isTrashResource(resources[0])) {
          return false
        }
        if (!capabilityStore.sharingCanRename && isIncomingShareResource(resources[0])) {
          return false
        }

        if (isProjectSpaceResource(resources[0])) {
          return false
        }

        // FIXME: Remove this check as soon as renaming shares works as expected.
        // Might be the case? Needs to be retested.
        const rootShareIncluded = resources.some((r) => r.remoteItemId && r.path === '/')
        if (rootShareIncluded) {
          return false
        }

        if (resources.length === 1 && resources[0].locked) {
          return false
        }

        const renameDisabled = resources.some((resource) => {
          return !resource.canRename({ user: userStore.user, ability }) || resource.processing
        })
        return !renameDisabled
      },
      class: 'oc-files-actions-rename-trigger'
    }
  ])

  return { actions }
}
