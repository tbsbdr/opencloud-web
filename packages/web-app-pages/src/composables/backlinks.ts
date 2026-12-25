import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useClientService } from '@opencloud-eu/web-pkg'
import { INDEX_FILE, dirname, isPageName } from './pageTree'

/** True if a page's stored content links to `fileId`; private links encode `!` and sometimes `$`. */
export function linksTo(content: string, fileId: string) {
  return content.replace(/%21/gi, '!').replace(/%24/gi, '$').includes(fileId)
}

/**
 * Pages of the space that link to `target`.
 * TODO: reads every page of the space (max 300), switch to a server-side link index or
 * full-text search once spaces get big.
 */
export function useBacklinks() {
  const { webdav } = useClientService()

  async function allPages(space: SpaceResource) {
    const pages: Resource[] = []
    const queue = ['/']
    while (queue.length && pages.length < 300) {
      const { children } = await webdav.listFiles(space, { path: queue.shift()! })
      for (const r of children) {
        if (r.name.startsWith('.')) {
          continue
        }
        if (r.isFolder) {
          queue.push(r.path)
        } else if (isPageName(r.name)) {
          pages.push(r)
        }
      }
    }
    return pages
  }

  async function find(space: SpaceResource, target: Resource) {
    const pages = (await allPages(space)).filter((p) => p.fileId !== target.fileId)
    // a folder page also stands for its folder, links to either count
    const ids = [target.fileId]
    if (target.name === INDEX_FILE && dirname(target.path) !== '/') {
      ids.push((await webdav.getFileInfo(space, { path: dirname(target.path) })).fileId)
    }
    const hits: Resource[] = []
    // a few requests at a time
    for (let i = 0; i < pages.length; i += 6) {
      await Promise.all(
        pages.slice(i, i + 6).map(async (p) => {
          const { body } = await webdav
            .getFileContents(space, { path: p.path })
            .catch(() => ({ body: '' }))
          if (ids.some((id) => linksTo(String(body ?? ''), id))) {
            hits.push(p)
          }
        })
      )
    }
    return hits
  }
  return { find }
}
