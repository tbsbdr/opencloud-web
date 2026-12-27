import type * as Y from 'yjs'
import { DEFAULT_YDOC_FRAGMENT } from './types'

/** What a document holds besides its text, by name. The values have to be JSON. */
export type NoteProperties = Record<string, unknown>

// next to the text in the shared doc, so peers see changes right away and undo leaves them alone
export function getYdocPropertiesMap(
  ydoc: Y.Doc,
  fragment = DEFAULT_YDOC_FRAGMENT
): Y.Map<unknown> {
  return ydoc.getMap(`${fragment}-properties`)
}

/** Sorted by name, all peers have to serialize the same. */
export function getYdocProperties(ydoc: Y.Doc, fragment = DEFAULT_YDOC_FRAGMENT): NoteProperties {
  const entries = [...getYdocPropertiesMap(ydoc, fragment).entries()]
  return Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : 1)))
}

/** Replaces all of them, e.g. with those of a file. */
export function setYdocProperties(
  ydoc: Y.Doc,
  properties: NoteProperties,
  fragment = DEFAULT_YDOC_FRAGMENT
) {
  const map = getYdocPropertiesMap(ydoc, fragment)
  ydoc.transact(() => {
    map.clear()
    Object.entries(properties).forEach(([name, value]) => map.set(name, value))
  })
}

/** Reads the properties of a stored note without opening it. Throws for something else than JSON. */
export function parseNoteProperties(content: string): NoteProperties {
  const properties = content ? JSON.parse(content)?.properties : undefined
  return properties && typeof properties === 'object' && !Array.isArray(properties)
    ? properties
    : {}
}
