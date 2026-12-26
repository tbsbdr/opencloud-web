import { urlJoin } from '@opencloud-eu/web-client'

/** a path with a leading and without a trailing slash, `/` for the root */
export function normalizePath(path: string) {
  return urlJoin(path || '/', { leadingSlash: true })
}
