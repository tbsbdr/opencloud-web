/** Reading Office files in the browser: they are zips of XML parts that point to each other. */

import type { JSZipObject } from 'jszip'

function parseXml(text: string) {
  const document = new DOMParser().parseFromString(text, 'application/xml')
  if (document.getElementsByTagName('parsererror').length) {
    throw new Error('The file is damaged')
  }
  return document
}

// every program picks its own prefixes, the ones here are those of Office
function getLocalName(tag: string) {
  return tag.split(':').pop()
}

/** All with that tag, whatever its prefix is in the file. */
export function findElements(node: Document | Element, tag: string) {
  const name = getLocalName(tag)
  return Array.from(node.getElementsByTagName('*')).filter(({ localName }) => localName === name)
}

export function findChildren(node: Element | undefined, tag: string) {
  return Array.from(node?.children ?? []).filter(({ localName }) => localName === getLocalName(tag))
}

function resolvePath(base: string, target: string) {
  if (target.startsWith('/')) {
    return target.slice(1)
  }
  const parts = base.split('/').slice(0, -1)
  for (const part of target.split('/')) {
    if (part === '..') {
      parts.pop()
    } else if (part !== '.') {
      parts.push(part)
    }
  }
  return parts.join('/')
}

// a small zip can hold more than a browser can take
const maxPartSize = 60 * 1024 * 1024

export async function openPackage(data: ArrayBuffer) {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(data)

  function has(path: string) {
    return !!zip.file(path)
  }
  // both numbers come from the file itself, JSZip checks them while it unpacks
  function getSize(file: JSZipObject) {
    return (file as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize
  }
  async function readPart(path: string) {
    const file = zip.file(path)
    if (!file) {
      throw new Error(`missing ${path}`)
    }
    if (getSize(file) > maxPartSize) {
      throw new Error('The file is too big')
    }
    return parseXml(await file.async('string'))
  }
  const parts = new Map<string, Promise<Document>>()
  /** Reads every part only once. */
  function part(path: string) {
    if (!parts.has(path)) {
      parts.set(path, readPart(path))
    }
    return parts.get(path)
  }
  function binary(path: string) {
    return zip.file(path)?.async('arraybuffer')
  }
  /** What a part points to by id: the path of another part, or a URL. */
  async function relations(path: string) {
    const relationsPath = path.replace(/([^/]+)$/, '_rels/$1.rels')
    const targets = new Map<string, string>()
    if (has(relationsPath)) {
      for (const relation of findElements(await part(relationsPath), 'Relationship')) {
        const target = relation.getAttribute('Target') || ''
        const isExternal = relation.getAttribute('TargetMode') === 'External'
        targets.set(relation.getAttribute('Id'), isExternal ? target : resolvePath(path, target))
      }
    }
    return targets
  }

  return { has, part, binary, relations }
}
