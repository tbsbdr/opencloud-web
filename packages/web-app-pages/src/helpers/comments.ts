import type { NoteProperties } from '@opencloud-eu/web-pkg/editor'

/**
 * One comment or answer. Each is a property of its own in the note, so nobody overwrites what
 * somebody else writes at the same time.
 */
export interface PageComment {
  /** the name at the time of writing */
  author: string
  authorId: string
  /** Markdown */
  text: string
  /** ISO date */
  at: string
  /** the text it was about when it got started, only for the first one of a thread */
  quote?: string
  resolved?: boolean
  /** for an answer, the id of the first comment. That one is also in the marks of the text. */
  replyTo?: string
}

export interface CommentThread {
  quote: string
  resolved: boolean
  messages: (PageComment & { id: string })[]
}

const propertyPrefix = 'comment:'

export function getCommentPropertyName(id: string) {
  return `${propertyPrefix}${id}`
}

/** By the id in the comment marks of the page. */
export function getCommentThreads(properties: NoteProperties): Record<string, CommentThread> {
  const comments = Object.entries(properties)
    .filter(([name, value]) => name.startsWith(propertyPrefix) && !!value)
    .map(([name, value]) => ({ ...(value as PageComment), id: name.slice(propertyPrefix.length) }))
    .filter(({ text, at }) => typeof text === 'string' && typeof at === 'string')
    .sort((a, b) => a.at.localeCompare(b.at))
  return Object.fromEntries(
    comments
      .filter(({ replyTo }) => !replyTo)
      .map((comment) => [
        comment.id,
        {
          quote: comment.quote ?? '',
          resolved: !!comment.resolved,
          messages: [comment, ...comments.filter(({ replyTo }) => replyTo === comment.id)]
        }
      ])
  )
}

/** The content of a note without its comments, those are not for everybody. */
export function removeComments(content: string) {
  try {
    const { properties = {}, ...note } = JSON.parse(content)
    const others = Object.entries(properties).filter(([name]) => !name.startsWith(propertyPrefix))
    return JSON.stringify(
      { ...note, ...(others.length && { properties: Object.fromEntries(others) }) },
      (key, value) =>
        key === 'marks' && Array.isArray(value)
          ? value.filter(({ type }) => type !== 'comment')
          : value
    )
  } catch {
    return content
  }
}
