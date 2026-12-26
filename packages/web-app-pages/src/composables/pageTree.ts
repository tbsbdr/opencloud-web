/** Pure helpers for the page tree. No IO, so they can be unit tested. */

export const META_FILE = '.pages.json'
export const INDEX_FILE = '_index.ocnote'
export const ASSETS_FOLDER = '.pages'
/** extension of new pages */
export const PAGE_EXT = 'ocnote'
/** what Pages opens and lists as pages; Markdown stays Markdown on disk */
export const PAGE_EXTS = ['ocnote', 'md', 'markdown']

export function isPageName(name: string): boolean {
  return PAGE_EXTS.includes(name.split('.').pop()?.toLowerCase() || '')
}

export function contentTypeFor(name: string): 'tiptap-json' | 'markdown' {
  return name.toLowerCase().endsWith(`.${PAGE_EXT}`) ? 'tiptap-json' : 'markdown'
}

export interface PageMeta {
  icon?: string
  /** `color:#rrggbb` or `file:<fileId>` of an image in the assets folder */
  cover?: string
}

/** Content of `.pages.json`: lives in every folder, describes its direct children. */
export interface FolderMeta {
  /** File ids in manual order. Unknown ids are ignored, missing ones go to the end. */
  order: string[]
  pages: Record<string, PageMeta>
}

interface Named {
  fileId?: string
  name?: string
}

export function emptyMeta(): FolderMeta {
  return { order: [], pages: {} }
}

/** Never throws: a broken or foreign file only costs the order, never content. */
export function parseMeta(raw: unknown): FolderMeta {
  try {
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw
    return {
      order: Array.isArray(data?.order)
        ? data.order.filter((x: unknown) => typeof x === 'string')
        : [],
      pages: data?.pages && typeof data.pages === 'object' ? data.pages : {}
    }
  } catch {
    return emptyMeta()
  }
}

/** Ordered items first, then everything new alphabetically. */
export function sortByOrder<T extends Named>(items: T[], order: string[]): T[] {
  const rank = new Map(order.map((id, i) => [id, i]))
  return [...items].sort((a, b) => {
    const ra = rank.get(a.fileId || '') ?? Infinity
    const rb = rank.get(b.fileId || '') ?? Infinity
    if (ra !== rb) {
      return ra - rb
    }
    return (a.name || '').localeCompare(b.name || '', undefined, {
      numeric: true,
      sensitivity: 'base'
    })
  })
}

/** What a folder shows as its children: no dot files, not the folder page, in manual order. */
export function visibleChildren<T extends Named>(children: T[], order: string[]): T[] {
  return sortByOrder(
    children.filter((r) => !r.name?.startsWith('.') && r.name !== INDEX_FILE),
    order
  )
}

/** New order with `id` placed before/after `targetId`, or at the end if target is unknown. */
export function placeInOrder(
  currentIds: string[],
  id: string,
  targetId: string | null,
  position: 'before' | 'after'
): string[] {
  const ids = currentIds.filter((x) => x !== id)
  const at = targetId ? ids.indexOf(targetId) : -1
  if (at === -1) {
    return [...ids, id]
  }
  ids.splice(position === 'before' ? at : at + 1, 0, id)
  return ids
}

export function pageTitle(name: string): string {
  return isPageName(name) ? name.slice(0, name.lastIndexOf('.')) : name
}

/** Title of the page at `path`: its file name; a folder page is named after its folder. */
export function titleOf(path: string, rootName: string): string {
  const name = path.split('/').pop() || ''
  if (name !== INDEX_FILE) {
    return name ? pageTitle(name) : rootName
  }
  const folder = dirname(path)
  return folder === '/' ? rootName : folder.slice(folder.lastIndexOf('/') + 1)
}

/** Route of a page or folder in Pages. */
export function pageRoute(driveAlias: string, path: string) {
  return { name: 'pages', params: { driveAliasAndItem: driveAlias + (path === '/' ? '' : path) } }
}

/** Characters WebDAV or sync clients choke on. */
export function safeFileName(title: string): string {
  return title.replace(/[\\/:*?"<>|]/g, '-').trim() || 'Untitled'
}

export function dirname(path: string): string {
  const i = path.replace(/\/+$/, '').lastIndexOf('/')
  return i <= 0 ? '/' : path.slice(0, i)
}

export function join(...parts: string[]): string {
  return ('/' + parts.join('/')).replace(/\/+/g, '/')
}

/** Target size for pasted images: longest edge at most `max`, never upscaled. */
export function fitWithin(width: number, height: number, max = 1600) {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}
