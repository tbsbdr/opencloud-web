import { computed, ref, shallowRef, unref, watch } from 'vue'
import PQueue from 'p-queue'
import { dirname, urlJoin } from '@opencloud-eu/web-client'
import { removeComments } from '../helpers/comments'
import { folderMetaFileName, parseFolderMeta, sortPages } from '../helpers/folderMeta'
import { getPageProperties } from '../helpers/pageProperties'
import {
  findIndexFile,
  isIndexFile,
  isListedInFolder,
  isNoteName,
  isTextPageName
} from '../helpers/pages'
import { getWebsitePageName, WebsiteEntry } from '../helpers/website'
import { PasswordRequiredError, usePublicFiles } from './usePublicFiles'

export interface WebsitePage {
  /** the path in the navigation, a folder stands for its index file */
  path: string
  /** empty for the start page */
  name: string
  content: string
  contentType: 'tiptap-json' | 'markdown'
  modified: string
}

export type Website = ReturnType<typeof useWebsite>

/** The link to a file leads to a folder that only has a name for it. */
function isSinglePage(root: WebsiteEntry) {
  return !root.fileId
}

/** The pages behind a public link, for everybody who has the link. */
export function useWebsite({ token, path }: { token: string; path: () => string }) {
  const storageKey = `oc.pages.website.${token}`
  const password = ref(sessionStorage.getItem(storageKey) ?? '')
  const files = usePublicFiles(token, () => unref(password))

  const state = ref<'loading' | 'ready' | 'locked' | 'failed'>('loading')
  const isPasswordWrong = ref(false)
  /** a link can also lead to a single page */
  const hasNavigation = ref(false)
  const page = shallowRef<WebsitePage | null>(null)

  // what got loaded once stays until the website gets opened again
  const listings = new Map<string, ReturnType<typeof files.list>>()
  function list(folder: string) {
    if (!listings.has(folder)) {
      const listing = files.list(folder)
      listing.catch(() => listings.delete(folder))
      listings.set(folder, listing)
    }
    return listings.get(folder)
  }

  /** Never throws, a folder that can't be read is empty. */
  async function loadFolder(folder: string): Promise<WebsiteEntry[]> {
    let order: string[] = []
    try {
      const { children } = await list(folder)
      if (children.some(({ name }) => name === folderMetaFileName)) {
        try {
          order = parseFolderMeta(await files.read(urlJoin(folder, folderMetaFileName))).order
        } catch (error) {
          console.error(error)
        }
      }
      const pages = children.filter(
        (child) => isListedInFolder(child) && (child.isFolder || isTextPageName(child.name))
      )
      return sortPages(pages, order)
    } catch (error) {
      console.error(error)
      return []
    }
  }

  // every icon is a request, the page itself should not have to wait for them
  const iconQueue = new PQueue({ concurrency: 4 })
  /** The icon is in the page itself. Never throws, resolves to nothing if there is none. */
  async function loadIcon({ path, name, isFolder }: WebsiteEntry) {
    if (!isFolder && !isNoteName(name)) {
      return undefined
    }
    try {
      const [content, { parseNoteProperties }] = await Promise.all([
        iconQueue.add(async () => {
          const file = isFolder ? findIndexFile((await list(path)).children)?.path : path
          return file && isNoteName(file) ? files.read(file) : ''
        }),
        import('@opencloud-eu/web-pkg/editor')
      ])
      return getPageProperties(parseNoteProperties(content)).icon
    } catch (error) {
      console.error(error)
      return undefined
    }
  }

  /** The file with the content and the entry it stands for. */
  async function findPage(root: WebsiteEntry, requestedPath: string) {
    if (isSinglePage(root)) {
      const [file] = (await list('/')).children
      return { entry: { ...file, path: '/' }, file }
    }
    if (isTextPageName(requestedPath)) {
      const { children } = await list(dirname(requestedPath) || '/')
      const file = children.find((child) => child.path === requestedPath)
      if (!file) {
        throw new Error('Page not found')
      }
      // a folder can be called `notes.md` as well
      if (!file.isFolder) {
        return { entry: file, file }
      }
    }
    const { self, children } = await list(requestedPath)
    return { entry: self, file: findIndexFile(children) }
  }

  let latestLoad = 0
  async function load() {
    const id = ++latestLoad
    // the form stays while a password gets checked
    if (unref(state) !== 'locked') {
      state.value = 'loading'
    }
    try {
      const { self: root } = await list('/')
      const { entry, file } = await findPage(root, path())
      const content = file ? await files.read(file.path) : ''
      if (id !== latestLoad) {
        return
      }
      const isNote = !!file && isNoteName(file.name)
      hasNavigation.value = !isSinglePage(root)
      page.value = {
        path: entry.path,
        // the name of an index file says nothing
        name: isIndexFile(entry) ? '' : getWebsitePageName(entry),
        content: isNote ? removeComments(content) : content,
        contentType: isNote ? 'tiptap-json' : 'markdown',
        modified: file?.modified ?? ''
      }
      state.value = 'ready'
    } catch (error) {
      if (id !== latestLoad) {
        return
      }
      if (error instanceof PasswordRequiredError) {
        // the owner can change the password of a link, the stored one is no use then
        password.value = ''
        sessionStorage.removeItem(storageKey)
        state.value = 'locked'
        return
      }
      console.error(error)
      state.value = 'failed'
    }
  }
  watch(path, load, { immediate: true })

  async function unlock(value: string) {
    isPasswordWrong.value = false
    password.value = value
    await load()
    isPasswordWrong.value = unref(state) === 'locked'
    if (unref(state) === 'ready') {
      sessionStorage.setItem(storageKey, value)
    }
  }

  return {
    state: computed(() => unref(state)),
    isPasswordWrong: computed(() => unref(isPasswordWrong)),
    hasNavigation: computed(() => unref(hasNavigation)),
    page: computed(() => unref(page)),
    loadFolder,
    loadIcon,
    unlock
  }
}
