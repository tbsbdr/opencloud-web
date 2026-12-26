import { ref } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { resolveFileNameDuplicate, useClientService } from '@opencloud-eu/web-pkg'
import {
  ASSETS_FOLDER,
  FolderMeta,
  INDEX_FILE,
  META_FILE,
  PAGE_EXT,
  contentTypeFor,
  pageTitle,
  isPageName,
  PageMeta,
  dirname,
  join,
  parseMeta,
  placeInOrder,
  safeFileName,
  visibleChildren
} from './pageTree'

/** Bumped after every change, tree nodes reload on it. */
export const treeVersion = ref(0)

/** The tree row being dragged; shared because nested tree levels are separate components. */
export const dragState: { node: Resource | null } = { node: null }

/**
 * Glue between tree and open editor: `flush` saves the open page before its file moves,
 * `relocate` lets the layout follow a moved page.
 */
export const pageHooks = {
  flush: async () => {},
  relocate: (() => {}) as (from: string, to: string) => void
}

/** Where a node's icon/cover lives: the `.pages.json` of its parent folder, keyed by its id. */
export interface MetaRef {
  metaFolder: string
  id: string
}

export function isPage(r: Resource) {
  return !r.isFolder && isPageName(r.name)
}

export function usePagesFs() {
  const { webdav } = useClientService()

  /** A missing or broken file reads as `parse(undefined)`, i.e. empty. */
  async function readJson<T>(space: SpaceResource, path: string, parse: (body: unknown) => T) {
    try {
      const { body, headers } = await webdav.getFileContents(space, { path })
      return { data: parse(body), etag: headers.ETag as string }
    } catch {
      return { data: parse(undefined), etag: '' }
    }
  }

  /**
   * Read-modify-write of a small JSON file with If-Match, retried when someone else wrote in
   * between; a new file is only created if it is still missing (If-None-Match).
   */
  async function updateJson<T>(
    space: SpaceResource,
    path: string,
    parse: (body: unknown) => T,
    change: (data: T) => void,
    serialize: (data: T) => unknown = (data) => data
  ) {
    for (let attempt = 0; ; attempt++) {
      const { data, etag } = await readJson(space, path, parse)
      change(data)
      try {
        await webdav.putFileContents(space, {
          path,
          content: JSON.stringify(serialize(data), null, 1),
          previousEntityTag: etag || undefined
        })
        return data
      } catch (e) {
        if (attempt >= 3) {
          throw e
        }
      }
    }
  }

  async function ensureAssetsFolder(space: SpaceResource) {
    try {
      await webdav.createFolder(space, { path: join('/', ASSETS_FOLDER), fetchFolder: false })
    } catch {
      // already there
    }
  }

  async function readMeta(space: SpaceResource, folder: string) {
    const { data } = await readJson(space, join(folder, META_FILE), parseMeta)
    return data
  }
  function updateMeta(space: SpaceResource, folder: string, change: (m: FolderMeta) => void) {
    return updateJson(space, join(folder, META_FILE), parseMeta, change)
  }

  async function listFolder(space: SpaceResource, folder: string) {
    const [{ resource, children }, meta] = await Promise.all([
      webdav.listFiles(space, { path: folder }),
      readMeta(space, folder)
    ])
    const items = visibleChildren(children, meta.order)
    const ids = new Set(items.map((r) => r.fileId))
    return {
      folder: resource,
      index: children.find((r) => r.name === INDEX_FILE),
      items,
      meta,
      // dropped ids are cleaned up on the next write
      staleIds: meta.order.filter((id) => !ids.has(id))
    }
  }

  async function metaRefFor(space: SpaceResource, r: Resource): Promise<MetaRef> {
    if (r.name !== INDEX_FILE) {
      return { metaFolder: dirname(r.path), id: r.fileId }
    }
    const folder = dirname(r.path)
    if (folder === '/') {
      return { metaFolder: '/', id: r.fileId }
    }
    const info = await webdav.getFileInfo(space, { path: folder })
    return { metaFolder: dirname(folder), id: info.fileId }
  }

  async function readPageMeta(space: SpaceResource, ref: MetaRef): Promise<PageMeta> {
    const meta = await readMeta(space, ref.metaFolder)
    return meta.pages[ref.id] || {}
  }

  async function setPageMeta(space: SpaceResource, ref: MetaRef, patch: PageMeta) {
    await updateMeta(space, ref.metaFolder, (m) => {
      const next = { ...m.pages[ref.id], ...patch }
      Object.keys(next).forEach(
        (k) => next[k as keyof PageMeta] || delete next[k as keyof PageMeta]
      )
      m.pages[ref.id] = next
    })
    treeVersion.value++
  }

  /** `name`, or the next free "name (n).ext", numbered the way Files numbers duplicates. */
  async function freeName(space: SpaceResource, folder: string, name: string, ext = '') {
    const { children } = await webdav.listFiles(space, { path: folder })
    return children.some((r) => r.name === name)
      ? resolveFileNameDuplicate(name, ext, children)
      : name
  }

  async function putNew(
    space: SpaceResource,
    folder: string,
    name: string,
    ext: string,
    content: string | ArrayBuffer = ''
  ) {
    const path = join(folder, await freeName(space, folder, name, ext))
    return webdav.putFileContents(space, { path, content })
  }

  async function placeInFolder(
    space: SpaceResource,
    folder: string,
    id: string,
    targetId: string | null,
    position: 'before' | 'after'
  ) {
    const { items, staleIds } = await listFolder(space, folder)
    const current = items.map((r) => r.fileId)
    await updateMeta(space, folder, (m) => {
      m.order = placeInOrder(current, id, targetId, position)
      staleIds.forEach((s) => delete m.pages[s])
    })
  }

  async function createPage(
    space: SpaceResource,
    folder: string,
    title: string,
    afterId: string | null = null,
    content = ''
  ) {
    const page = await putNew(
      space,
      folder,
      `${safeFileName(title)}.${PAGE_EXT}`,
      PAGE_EXT,
      content
    )
    await placeInFolder(space, folder, page.fileId, afterId, 'after')
    treeVersion.value++
    return page
  }

  /** "Folder with page" (Notion-like section) or a plain folder. */
  async function createFolder(
    space: SpaceResource,
    parent: string,
    title: string,
    withPage: boolean
  ) {
    const path = join(parent, await freeName(space, parent, safeFileName(title)))
    const folder = await webdav.createFolder(space, { path })
    const page = withPage
      ? await webdav.putFileContents(space, { path: join(path, INDEX_FILE), content: '' })
      : null
    await placeInFolder(space, parent, folder.fileId, null, 'after')
    treeVersion.value++
    return page || folder
  }

  async function uploadFiles(space: SpaceResource, folder: string, files: File[]) {
    const created: Resource[] = []
    for (const file of files) {
      const dot = file.name.lastIndexOf('.')
      const ext = dot > 0 ? file.name.slice(dot + 1) : ''
      created.push(await putNew(space, folder, file.name, ext, await file.arrayBuffer()))
    }
    treeVersion.value++
    return created
  }

  async function createFolderPage(space: SpaceResource, folder: string) {
    const page = await webdav.putFileContents(space, {
      path: join(folder, INDEX_FILE),
      content: ''
    })
    treeVersion.value++
    return page
  }

  /**
   * A page that gets children becomes a folder: `X.ocnote` → `X/_index.ocnote`.
   * The move keeps file id, versions and shares of the page itself.
   */
  async function ensureFolderPage(space: SpaceResource, page: Resource): Promise<string> {
    if (page.isFolder) {
      return page.path
    }
    if (page.name === INDEX_FILE) {
      return dirname(page.path)
    }
    if (contentTypeFor(page.name) !== 'tiptap-json') {
      // the folder page is always an .ocnote; moving Markdown into it would corrupt it
      throw new Error('Markdown files cannot have subpages')
    }
    const parent = dirname(page.path)
    const folderPath = join(parent, pageTitle(page.name))
    let folder: Resource
    try {
      folder = await webdav.createFolder(space, { path: folderPath })
    } catch {
      folder = await webdav.getFileInfo(space, { path: folderPath })
    }
    const hasIndex = await webdav.getFileInfo(space, { path: join(folderPath, INDEX_FILE) }).then(
      () => true,
      () => false
    )
    if (hasIndex) {
      throw new Error(`"${folderPath}" already has a page`)
    }
    await pageHooks.flush()
    await webdav.moveFiles(space, { path: page.path }, space, {
      path: join(folderPath, INDEX_FILE)
    })
    pageHooks.relocate(page.path, join(folderPath, INDEX_FILE))
    await updateMeta(space, parent, (m) => {
      m.order = m.order.map((id) => (id === page.fileId ? folder.fileId : id))
      if (m.pages[page.fileId]) {
        m.pages[folder.fileId] = m.pages[page.fileId]
        delete m.pages[page.fileId]
      }
    })
    treeVersion.value++
    return folderPath
  }

  async function createSubpage(space: SpaceResource, parent: Resource, title: string) {
    const folder = await ensureFolderPage(space, parent)
    return createPage(space, folder, title)
  }

  /** Drag and drop: reorder within a folder, or move to another folder (carrying icon/cover). */
  async function moveNode(
    space: SpaceResource,
    node: Resource,
    target: Resource,
    position: 'before' | 'after' | 'inside'
  ) {
    if (node.fileId === target.fileId) {
      return
    }
    const targetFolder =
      position === 'inside' ? await ensureFolderPage(space, target) : dirname(target.path)
    if (node.isFolder && (targetFolder + '/').startsWith(node.path.replace(/\/$/, '') + '/')) {
      throw new Error('A folder cannot be moved into itself')
    }
    const sourceFolder = dirname(node.path)
    if (sourceFolder !== targetFolder) {
      await pageHooks.flush()
      await webdav.moveFiles(space, { path: node.path }, space, {
        path: join(targetFolder, node.name)
      })
      pageHooks.relocate(node.path, join(targetFolder, node.name))
      let carried: PageMeta | undefined
      await updateMeta(space, sourceFolder, (m) => {
        carried = m.pages[node.fileId]
        delete m.pages[node.fileId]
        m.order = m.order.filter((id) => id !== node.fileId)
      })
      if (carried) {
        await updateMeta(space, targetFolder, (m) => {
          m.pages[node.fileId] = carried!
        })
      }
    }
    if (position === 'inside') {
      await placeInFolder(space, targetFolder, node.fileId, null, 'after')
    } else {
      await placeInFolder(space, targetFolder, node.fileId, target.fileId, position)
    }
    treeVersion.value++
  }

  /** Keyboard alternative to drag and drop. */
  async function moveBy(space: SpaceResource, node: Resource, delta: -1 | 1) {
    const folder = dirname(node.path)
    const { items } = await listFolder(space, folder)
    const i = items.findIndex((r) => r.fileId === node.fileId)
    const neighbour = items[i + delta]
    if (!neighbour) {
      return
    }
    await placeInFolder(
      space,
      folder,
      node.fileId,
      neighbour.fileId,
      delta < 0 ? 'before' : 'after'
    )
    treeVersion.value++
  }

  /** Renames the page file, or the folder for a folder page. Returns the new page path. */
  async function renamePage(space: SpaceResource, page: Resource, title: string) {
    const name = safeFileName(title)
    if (page.name === INDEX_FILE) {
      const folder = dirname(page.path)
      if (folder === '/') {
        return page.path
      }
      const target = join(dirname(folder), name)
      await webdav.moveFiles(space, { path: folder }, space, { path: target })
      treeVersion.value++
      return join(target, INDEX_FILE)
    }
    // keeps the extension: a Markdown page stays Markdown
    const target = join(dirname(page.path), `${name}.${page.name.split('.').pop()}`)
    await webdav.moveFiles(space, { path: page.path }, space, { path: target })
    treeVersion.value++
    return target
  }

  async function uploadCover(space: SpaceResource, file: File) {
    await ensureAssetsFolder(space)
    const ext = file.name.split('.').pop() || 'png'
    const saved = await putNew(
      space,
      join('/', ASSETS_FOLDER),
      `cover-${Date.now()}.${ext}`,
      ext,
      await file.arrayBuffer()
    )
    return saved.fileId
  }

  async function coverUrl(space: SpaceResource, fileId: string) {
    const { body } = await webdav.getFileContents(space, { fileId }, { responseType: 'blob' })
    return URL.createObjectURL(body as Blob)
  }

  return {
    readJson,
    updateJson,
    ensureAssetsFolder,
    listFolder,
    metaRefFor,
    readPageMeta,
    setPageMeta,
    createPage,
    createFolderPage,
    createFolder,
    uploadFiles,
    createSubpage,
    ensureFolderPage,
    moveNode,
    moveBy,
    renamePage,
    uploadCover,
    coverUrl
  }
}
