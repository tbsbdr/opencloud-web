import type { NoteProperties } from '@opencloud-eu/web-pkg/editor'

/** What makes a page recognizable. It is stored in the note itself, next to its text. */
export interface PageProperties {
  /** an emoji */
  icon?: string
  /** `color:#rrggbb`, or an image as data URL */
  cover?: string
  /** how it looks as a website */
  website?: { hideNavigation?: boolean; hideUpdated?: boolean }
}

/** Only the known ones, anybody can write something else into a file. */
export function getPageProperties({ icon, cover, website }: NoteProperties): PageProperties {
  return {
    ...(typeof icon === 'string' && { icon }),
    ...(typeof cover === 'string' && { cover }),
    ...(website && typeof website === 'object' && { website })
  }
}

/**
 * The cover as background, null if there is none. Only real colors and images, anything else in a
 * style could load something from another server.
 */
export function getCoverStyle(cover = '') {
  const color = /^color:(#[0-9a-f]{6})$/i.exec(cover)?.[1]
  if (color) {
    return { backgroundColor: color }
  }
  return /^data:image\/[a-z]+;base64,[a-z0-9+/=]+$/i.test(cover)
    ? { backgroundImage: `url("${cover}")` }
    : null
}
