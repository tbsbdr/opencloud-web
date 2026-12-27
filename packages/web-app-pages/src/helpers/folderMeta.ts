import type { Resource } from '@opencloud-eu/web-client'
import { SortDir } from '@opencloud-eu/design-system/helpers'
import { nameSort, sortHelper } from '@opencloud-eu/web-pkg'

/** Lies in a folder and describes what is directly in it. The same for everybody. */
export const folderMetaFileName = '.pages.json'

export interface PageMeta {
  /** an emoji */
  icon?: string
  /** `color:#rrggbb`, or `file:<fileId>` of an image */
  cover?: string
  /** how it looks as a website */
  website?: { hideNavigation?: boolean; hideUpdated?: boolean }
}

export interface FolderMeta {
  /**
   * File ids in the order the users gave them. Can hold ids of pages that are gone, a page that
   * comes back finds its place again.
   */
  order: string[]
  /** by file id */
  pages: Record<string, PageMeta>
}

export type PagePosition = 'before' | 'after'

/**
 * Throws for something else than JSON, so nobody overwrites it. Within it only the known parts are
 * checked, all others stay.
 */
export function parseFolderMeta(content: string): FolderMeta {
  const data = JSON.parse(content)
  const pages = Object.entries<PageMeta>(data?.pages ?? {}).filter(([, page]) => !!page)
  return {
    ...data,
    order: Array.isArray(data?.order)
      ? data.order.filter((id: unknown) => typeof id === 'string')
      : [],
    pages: Object.fromEntries(
      pages.map(([id, { icon, cover, ...page }]) => [
        id,
        {
          ...page,
          ...(typeof icon === 'string' && { icon }),
          ...(typeof cover === 'string' && { cover })
        }
      ])
    )
  }
}

/** Changes what is known about a page, empty values get removed. */
export function changePageMeta({ pages }: FolderMeta, id: string, patch: PageMeta) {
  const entries = Object.entries({ ...pages[id], ...patch }).filter(([, value]) => !!value)
  if (entries.length) {
    pages[id] = Object.fromEntries(entries)
  } else {
    delete pages[id]
  }
}

/** Only real colors, anything else in a style could load something from another server. */
export function getCoverColor(cover = '') {
  return /^color:(#[0-9a-f]{6})$/i.exec(cover)?.[1]
}

export function getCoverFileId(cover = '') {
  return cover.startsWith('file:') ? cover.slice('file:'.length) : undefined
}

/** The pages in their manual order, followed by those that have no place yet. */
export function sortPages<T extends Pick<Resource, 'fileId' | 'name'>>(
  pages: T[],
  order: string[]
): T[] {
  const ranks = new Map(order.map((id, index) => [id, index]))
  const placed = pages.filter(({ fileId }) => ranks.has(fileId))
  const unplaced = pages.filter(({ fileId }) => !ranks.has(fileId))
  return [
    ...placed.sort((a, b) => ranks.get(a.fileId) - ranks.get(b.fileId)),
    ...sortHelper(unplaced, [nameSort], nameSort.name, SortDir.Asc, true)
  ]
}

/** The ids with `id` moved next to `targetId`, or to the end if the target is gone. */
export function placePage(ids: string[], id: string, targetId: string, position: PagePosition) {
  const others = ids.filter((other) => other !== id)
  const targetIndex = others.indexOf(targetId)
  if (targetIndex === -1) {
    return [...others, id]
  }
  return others.toSpliced(position === 'before' ? targetIndex : targetIndex + 1, 0, id)
}

/**
 * Moves a page in the order. Pages without a place so far get the one where the user sees them, the
 * ones others placed meanwhile stay.
 */
export function arrangePage(
  meta: FolderMeta,
  { id, targetId, position }: { id: string; targetId: string; position: PagePosition },
  shownIds: string[]
) {
  const known = [...meta.order, ...shownIds.filter((shownId) => !meta.order.includes(shownId))]
  meta.order = placePage(known, id, targetId, position)
}
