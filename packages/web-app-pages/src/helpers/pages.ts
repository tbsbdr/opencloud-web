import {
  dirname,
  extractNameWithoutExtension,
  isSpaceResource,
  Resource,
  SpaceResource
} from '@opencloud-eu/web-client'
import {
  createFileRouteOptions,
  createLocationSpaces,
  queryItemAsString
} from '@opencloud-eu/web-pkg'
import type { RouteLocation } from 'vue-router'

/** Name of the folder view. */
export const pagesViewMode = 'resource-pages'

/** Names of the panels in the sidebar. */
export const commentsPanelName = 'page-comments'
export const publishPanelName = 'page-publish'

/** Query item with the file id of the page that is open in the folder of the route. */
export const pageIdQueryName = 'pageId'

/** Query item with the id of the heading to scroll to, a hash would not survive the login. */
export const sectionQueryName = 'section'

/** Names of the file that holds the content of its folder, the first one wins. */
export const indexFileNames = ['_index.ocnote', '_index.md']

/** What gets shown and edited as a text with a title, Markdown stays Markdown on disk. */
const textPageExtensions = new Set(['ocnote', 'md', 'markdown'])

/** Formats a user writes in. Everything else, e.g. images, isn't listed next to the pages. */
const documentExtensions = new Set([
  ...textPageExtensions,
  'txt',
  'pdf',
  'doc',
  'docx',
  'odt',
  'xls',
  'xlsx',
  'ods',
  'ppt',
  'pptx',
  'odp'
])

export function getExtension(name: string) {
  return name.split('.').pop().toLowerCase()
}

/** The format of pages that can do everything, see also `indexFileNames`. */
export function isNoteName(name: string) {
  return getExtension(name) === 'ocnote'
}

export function isTextPageName(name: string) {
  return textPageExtensions.has(getExtension(name))
}

/** Other formats keep their extension, it tells what opens. */
export function getPageName(resource: Resource) {
  return !resource.isFolder && isTextPageName(resource.name)
    ? extractNameWithoutExtension(resource)
    : resource.name
}

/** Without characters WebDAV or sync clients choke on. */
export function getSafeFileName(title: string) {
  return title.replace(/[\\/:*?"<>|]/g, '-').trim()
}

/** What a page is called, `resource` is the folder for the page of a folder. */
export function getPageTitle(space: SpaceResource, resource: Resource) {
  if (isSpaceResource(resource) || resource.path === '/') {
    return space.name
  }
  return resource.isFolder ? resource.name : extractNameWithoutExtension(resource)
}

export function isIndexFile({ isFolder, name }: Pick<Resource, 'isFolder' | 'name'>) {
  return !isFolder && indexFileNames.includes(name.toLowerCase())
}

/** Whether a folder shows it as its content, in contrast to hidden files and its own page. */
export function isListedInFolder(resource: Pick<Resource, 'isFolder' | 'name'>) {
  return !resource.name.startsWith('.') && !isIndexFile(resource)
}

export function findIndexFile<T extends Pick<Resource, 'isFolder' | 'name'>>(
  resources: T[]
): T | undefined {
  for (const name of indexFileNames) {
    const index = resources.find((r) => !r.isFolder && r.name.toLowerCase() === name)
    if (index) {
      return index
    }
  }
}

/** Whether a file is listed as page. An index file isn't, its folder stands for it. */
export function isPageFile(resource: Resource) {
  return (
    !resource.isFolder &&
    !isIndexFile(resource) &&
    documentExtensions.has(getExtension(resource.name))
  )
}

export function createFolderLocation(
  space: SpaceResource,
  { path, fileId }: Pick<Resource, 'path' | 'fileId'>
) {
  return createLocationSpaces(
    'files-spaces-generic',
    createFileRouteOptions(space, { path, fileId })
  )
}

/** Whether a route shows the file as page. */
export function isPageInRoute({ query }: Pick<RouteLocation, 'query'>, { fileId }: Resource) {
  return queryItemAsString(query[pageIdQueryName]) === fileId
}

/** The route of a file as page: its folder, with the file open in it. */
export function createPageLocation(space: SpaceResource, resource: Resource) {
  const { path, parentFolderId, fileId } = resource
  const location = createFolderLocation(space, { path: dirname(path), fileId: parentFolderId })
  // an index file is what its folder shows anyway
  return isIndexFile(resource)
    ? location
    : { ...location, query: { ...location.query, [pageIdQueryName]: fileId } }
}
