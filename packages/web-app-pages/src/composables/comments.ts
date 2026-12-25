import { ref } from 'vue'
import type { SpaceResource } from '@opencloud-eu/web-client'
import { useClientService, useUserStore } from '@opencloud-eu/web-pkg'
import { ASSETS_FOLDER, join } from './pageTree'

export interface CommentMessage {
  id: string
  author: string
  authorId: string
  text: string
  at: string
}
export interface CommentThread {
  quote: string
  resolved: boolean
  messages: CommentMessage[]
}
export type CommentThreads = Record<string, CommentThread>

/** Threads live next to the page assets; the page only holds the anchor marks with the ids. */
export function commentsPath(fileId: string) {
  return join(join('/', ASSETS_FOLDER), `comments-${fileId.replace(/[^A-Za-z0-9-]/g, '_')}.json`)
}

export function parseThreads(body: unknown): CommentThreads {
  try {
    const data = typeof body === 'string' ? JSON.parse(body) : body
    return data && typeof data === 'object' && data.threads ? data.threads : {}
  } catch {
    return {}
  }
}

// TODO: other people's new comments show up on the next load (panel open), no live sync
export function useComments(space: SpaceResource, fileId: string) {
  const { webdav } = useClientService()
  const userStore = useUserStore()
  const threads = ref<CommentThreads>({})
  const path = commentsPath(fileId)

  async function read() {
    try {
      const { body, headers } = await webdav.getFileContents(space, { path })
      return { threads: parseThreads(body), etag: headers.ETag as string }
    } catch {
      return { threads: {} as CommentThreads, etag: '' }
    }
  }
  async function load() {
    threads.value = (await read()).threads
  }
  /** Read-modify-write with If-Match, like the folder meta. */
  async function update(change: (t: CommentThreads) => void) {
    try {
      await webdav.createFolder(space, { path: join('/', ASSETS_FOLDER), fetchFolder: false })
    } catch {
      // already there
    }
    for (let attempt = 0; ; attempt++) {
      const current = await read()
      change(current.threads)
      try {
        await webdav.putFileContents(space, {
          path,
          content: JSON.stringify({ threads: current.threads }, null, 1),
          previousEntityTag: current.etag || undefined
        })
        threads.value = current.threads
        return
      } catch (e) {
        if (attempt >= 3) {
          throw e
        }
      }
    }
  }
  function message(text: string): CommentMessage {
    const user = userStore.user
    return {
      id: crypto.randomUUID(),
      author: user?.displayName || '',
      authorId: user?.id || '',
      text,
      at: new Date().toISOString()
    }
  }
  return {
    threads,
    load,
    start: (id: string, quote: string, text: string) =>
      update((t) => {
        t[id] = { quote, resolved: false, messages: [message(text)] }
      }),
    reply: (id: string, text: string) =>
      update((t) => {
        t[id]?.messages.push(message(text))
      }),
    setResolved: (id: string, resolved: boolean) =>
      update((t) => {
        if (t[id]) {
          t[id].resolved = resolved
        }
      })
  }
}
