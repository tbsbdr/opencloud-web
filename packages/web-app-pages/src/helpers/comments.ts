export interface CommentMessage {
  id: string
  /** the name at the time of writing */
  author: string
  authorId: string
  text: string
  /** ISO date */
  at: string
}

export interface CommentThread {
  /** the text it was about when it got started */
  quote: string
  resolved: boolean
  messages: CommentMessage[]
}

export interface PageCommentsFile {
  /** by the id in the comment marks of the page */
  threads: Record<string, CommentThread>
}

/** One file per page, named after its file id. A page keeps its comments when it moves. */
export function getCommentsFileName(fileId: string) {
  return `comments-${fileId.replace(/[^A-Za-z0-9-]/g, '_')}.json`
}

/** The content of a note without the marks of its comments, those are not for everybody. */
export function removeCommentMarks(content: string) {
  try {
    return JSON.stringify(JSON.parse(content), (key, value) =>
      key === 'marks' && Array.isArray(value)
        ? value.filter(({ type }) => type !== 'comment')
        : value
    )
  } catch {
    return content
  }
}

/** Throws for something else than JSON, so nobody overwrites it. */
export function parseComments(content: string): PageCommentsFile {
  const data = JSON.parse(content)
  const threads = Object.entries<CommentThread>(data?.threads ?? {}).filter(([, thread]) =>
    Array.isArray(thread?.messages)
  )
  return { ...data, threads: Object.fromEntries(threads) }
}
