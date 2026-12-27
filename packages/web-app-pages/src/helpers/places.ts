import type { Resource, SpaceResource } from '@opencloud-eu/web-client'

/** A folder a page can go to. */
export interface Place {
  space: SpaceResource
  /** what people call the space */
  spaceName: string
  folder: Resource
  /** titles of some pages in it, they tell more about it than its name */
  pages: string[]
  /** whether others can see what is in it */
  isShared: boolean
}

function getParts({ spaceName, folder }: Place) {
  return [spaceName, ...folder.path.split('/').filter(Boolean)]
}

/** Where a folder is, for people: its space and the folders down to it. */
export function getPlaceLabel(place: Place) {
  return getParts(place).join(' › ')
}

export function getPlaceName(place: Place) {
  return getParts(place).at(-1)
}

export function getPlaceParentLabel(place: Place) {
  return getParts(place).slice(0, -1).join(' › ')
}
