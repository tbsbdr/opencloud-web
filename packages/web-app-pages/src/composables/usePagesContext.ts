import { computed, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  useClientService,
  useMessages,
  useRouteParam,
  useRouter,
  useSpacesStore
} from '@opencloud-eu/web-pkg'
import { dirname, isPageName, pageRoute } from './pageTree'
import { usePagesFs } from './usePagesFs'
import { useDocxImport } from './docxImport'
import { usePageFormats } from './pageFormats'

/**
 * Space, path and actions of the current Pages route. The page view, the sidebar nav and the
 * New menu are separate components (the latter two live in the runtime sidebar), so each reads
 * the route on its own.
 */
export function usePagesContext() {
  const { $gettext } = useGettext()
  const router = useRouter()
  const clientService = useClientService()
  const spacesStore = useSpacesStore()
  const { showMessage, showErrorMessage } = useMessages()
  const { docxToPage } = useDocxImport()
  const { markdownToPage } = usePageFormats()
  const fs = usePagesFs()
  const driveAliasAndItem = useRouteParam('driveAliasAndItem')

  if (!spacesStore.spacesInitialized) {
    spacesStore.loadSpaces({ graphClient: clientService.graphAuthenticated })
  }
  const spaces = computed<SpaceResource[]>(() =>
    spacesStore.spaces.filter(
      (s) => s.id === spacesStore.personalSpace?.id || s.driveType === 'project'
    )
  )
  const param = computed(() => String(unref(driveAliasAndItem) || ''))
  const space = computed(() =>
    unref(spaces).find(
      (s) => unref(param) === s.driveAlias || unref(param).startsWith(`${s.driveAlias}/`)
    )
  )
  const path = computed(() =>
    unref(space) ? unref(param).slice(unref(space)!.driveAlias.length) || '/' : '/'
  )
  const isPageFile = computed(() => isPageName(unref(path)))

  function go(s: SpaceResource, p: string, replace = false) {
    const to = pageRoute(s.driveAlias, p)
    return replace ? router.replace(to) : router.push(to)
  }
  async function guard<T>(fn: () => Promise<T>) {
    try {
      return await fn()
    } catch (e) {
      showErrorMessage({ title: $gettext('Action failed'), errors: [e as Error] })
    }
  }
  function currentFolder() {
    return unref(isPageFile) ? dirname(unref(path)) : unref(path)
  }
  async function open(created: Resource | undefined) {
    if (created) {
      await go(unref(space)!, created.path)
    }
  }

  return {
    fs,
    spaces,
    space,
    path,
    isPageFile,
    go,
    guard,
    currentFolder,
    newPage: async () =>
      open(await guard(() => fs.createPage(unref(space)!, currentFolder(), $gettext('Untitled')))),
    newFolder: async (withPage: boolean) =>
      open(
        await guard(() =>
          fs.createFolder(
            unref(space)!,
            currentFolder(),
            withPage ? $gettext('New section') : $gettext('New folder'),
            withPage
          )
        )
      ),
    upload: (files: File[]) => guard(() => fs.uploadFiles(unref(space)!, currentFolder(), files)),
    /** a Word or Markdown file as a new page next to the current one; the file itself is not kept */
    importDocument: async (file: File) => {
      const page = await guard(async () => {
        const toPage = /\.docx$/i.test(file.name) ? docxToPage : markdownToPage
        const { title, content } = await toPage(file)
        return fs.createPage(unref(space)!, currentFolder(), title, null, content)
      })
      if (page) {
        showMessage({ title: $gettext('Document imported') })
        await open(page)
      }
    },
    addSubpage: async (item: Resource) =>
      open(await guard(() => fs.createSubpage(unref(space)!, item, $gettext('Untitled'))))
  }
}
