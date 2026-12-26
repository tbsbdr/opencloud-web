import { urlJoin } from '@opencloud-eu/web-client'

/** a path with a leading and without a trailing slash, `/` for the root */
export function normalizePath(path: string) {
  return urlJoin(path || '/', { leadingSlash: true })
}

/** whether a path is another one or below it, at any depth */
export function isPathAtOrBelow(path: string, basePath: string) {
  const normalizedPath = normalizePath(path)
  const normalizedBase = normalizePath(basePath)
  return (
    normalizedBase === '/' ||
    normalizedPath === normalizedBase ||
    normalizedPath.startsWith(`${normalizedBase}/`)
  )
}

/** a path at or below a base path, after the base path got moved to a new one */
export function rebasePath(path: string, oldBasePath: string, newBasePath: string) {
  return `${normalizePath(newBasePath)}${normalizePath(path).slice(normalizePath(oldBasePath).length)}`
}
