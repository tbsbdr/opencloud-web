import { shallowReactive } from 'vue'
import PQueue from 'p-queue'
import { HttpError, Resource, SpaceResource, urlJoin } from '@opencloud-eu/web-client'
import { useClientService } from '@opencloud-eu/web-pkg'
import { getPageProperties, PageProperties } from '../helpers/pageProperties'
import { indexFileNames, isNoteName } from '../helpers/pages'

interface Entry {
  etag: string
  properties: PageProperties
}

// shared by everything that shows pages, by space and file id
const entries = shallowReactive(new Map<string, Entry>())
// every page is a request, the ones of the open page should not have to wait for them
const queue = new PQueue({ concurrency: 4 })
const noProperties: Readonly<PageProperties> = Object.freeze({})

function getKey(space: SpaceResource, { fileId }: Resource) {
  return `${space.id}:${fileId}`
}

/** Icons and covers of pages that are not open. They are in the notes, so these get read. */
export function usePageProperties() {
  const { webdav } = useClientService()

  /** What is known about a file or folder, empty before it got loaded. Reactive. */
  function getProperties(space: SpaceResource, resource: Resource): Readonly<PageProperties> {
    return entries.get(getKey(space, resource))?.properties ?? noProperties
  }

  /** For the open page, which knows its properties before they are stored. */
  function setProperties(space: SpaceResource, resource: Resource, properties: PageProperties) {
    entries.set(getKey(space, resource), { etag: resource.etag, properties })
  }

  async function readProperties(space: SpaceResource, resource: Resource) {
    // a folder looks like its page
    const path = resource.isFolder ? urlJoin(resource.path, indexFileNames[0]) : resource.path
    // only here, everything else works without the editor
    const [{ body }, { parseNoteProperties }] = await Promise.all([
      webdav.getFileContents(space, { path }),
      import('@opencloud-eu/web-pkg/editor')
    ])
    return getPageProperties(parseNoteProperties(body))
  }

  /** Reads them again if the file changed. Never throws, a page without an icon does no harm. */
  async function loadProperties(space: SpaceResource, resource: Resource) {
    const key = getKey(space, resource)
    const { etag, isFolder, isInVault, name } = resource
    // what is in a vault is encrypted here, only the app of the file can read it
    if ((!isFolder && !isNoteName(name)) || isInVault || entries.get(key)?.etag === etag) {
      return
    }
    // what is known so far stays until then
    const entry = { etag, properties: getProperties(space, resource) }
    entries.set(key, entry)
    try {
      const properties = await queue.add(() => readProperties(space, resource))
      if (entries.get(key) === entry) {
        entries.set(key, { etag, properties })
      }
    } catch (error) {
      const hasNoPage = error instanceof HttpError && error.statusCode === 404
      if (!hasNoPage) {
        console.error(error)
      }
      if (entries.get(key) === entry) {
        entries.set(key, { etag, properties: noProperties })
      }
    }
  }

  return { getProperties, setProperties, loadProperties }
}
