import type { Resource } from '@opencloud-eu/web-client'

/** What the page of a folder can be called, the first one for new ones. */
export const indexFileNames = ['_index.ocnote', '_index.md']

/** Whether a file is the page of its folder. */
export function isIndexFile({ isFolder, name }: Pick<Resource, 'isFolder' | 'name'>) {
  return !isFolder && indexFileNames.includes(name.toLowerCase())
}
