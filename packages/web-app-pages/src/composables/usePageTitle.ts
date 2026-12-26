import { computed, ref, unref, watch } from 'vue'
import {
  extractNameWithoutExtension,
  isSpaceResource,
  Resource,
  SpaceResource
} from '@opencloud-eu/web-client'
import { useAbility, useRenameResource, useUserStore } from '@opencloud-eu/web-pkg'

/** Without characters WebDAV or sync clients choke on. */
export function getSafeFileName(title: string) {
  return title.replace(/[\\/:*?"<>|]/g, '-').trim()
}

/** The title of a page is the name of its file or folder, changing it renames that. */
export function usePageTitle({
  space,
  resource,
  save
}: {
  space: () => SpaceResource
  /** the file, or the folder for the page of a folder */
  resource: () => Resource
  /** saves pending changes, resolves to false if that failed */
  save: () => Promise<boolean>
}) {
  const { renameResource } = useRenameResource()
  const userStore = useUserStore()
  const ability = useAbility()

  const isRoot = computed(() => isSpaceResource(resource()) || resource().path === '/')
  const currentTitle = computed(() => {
    if (unref(isRoot)) {
      return space().name
    }
    const { name, isFolder } = resource()
    return isFolder ? name : extractNameWithoutExtension(resource())
  })
  const canRename = computed(
    () =>
      !unref(isRoot) &&
      !resource().locked &&
      !!resource().canRename?.({ user: userStore.user, ability })
  )

  const title = ref(unref(currentTitle))
  watch(currentTitle, (newTitle) => (title.value = newTitle))

  let isRenaming = false
  async function rename() {
    if (isRenaming) {
      return
    }
    // the field shows several lines, but a file name is one
    const newTitle = getSafeFileName(unref(title).replace(/\s*\n\s*/g, ' '))
    if (!unref(canRename) || !newTitle || newTitle === unref(currentTitle)) {
      title.value = unref(currentTitle)
      return
    }
    const { isFolder, extension } = resource()
    isRenaming = true
    try {
      // the app writes to the old path as long as it has changes
      if (await save()) {
        await renameResource(
          space(),
          resource(),
          isFolder || !extension ? newTitle : `${newTitle}.${extension}`
        )
      }
    } finally {
      isRenaming = false
      title.value = unref(currentTitle)
    }
  }

  return { title, currentTitle, canRename, rename }
}
