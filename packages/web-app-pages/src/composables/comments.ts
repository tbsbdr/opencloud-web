import { ref } from 'vue'
import type { SpaceResource } from '@opencloud-eu/web-client'
import { useUserStore } from '@opencloud-eu/web-pkg'
import { ASSETS_FOLDER, join } from './pageTree'
import { usePagesFs } from './usePagesFs'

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
  const fs = usePagesFs()
  const userStore = useUserStore()
  const threads = ref<CommentThreads>({})
  const path = commentsPath(fileId)

  async function load() {
    threads.value = (await fs.readJson(space, path, parseThreads)).data
  }
  async function update(change: (t: CommentThreads) => void) {
    await fs.ensureAssetsFolder(space)
    threads.value = await fs.updateJson(space, path, parseThreads, change, (t) => ({ threads: t }))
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
  function start(id: string, quote: string, text: string) {
    return update((t) => {
      t[id] = { quote, resolved: false, messages: [message(text)] }
    })
  }
  function reply(id: string, text: string) {
    return update((t) => {
      t[id]?.messages.push(message(text))
    })
  }
  function setResolved(id: string, resolved: boolean) {
    return update((t) => {
      if (t[id]) {
        t[id].resolved = resolved
      }
    })
  }
  return { threads, load, start, reply, setResolved }
}
