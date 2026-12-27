import { RouteMeta } from 'vue-router'

type Dictionary<T> = { [key: string]: T }

export type QueryValue = string | (string | null)[]
export type LocationQuery = Dictionary<QueryValue>

export type ParamValue = string

export const authContextValues = [
  'anonymous',
  'user',
  'idp',
  'publicLink',
  'guest',
  'hybrid'
] as const
export type AuthContext = (typeof authContextValues)[number]

/**
 * What surrounds a route:
 *  - bare: nothing at all, typically used for login and authentication pages, showing a loading
 *    spinner.
 *  - plain: the OpenCloud logo and a card in the middle, typically used for pages like access denied
 *    or public link password forms.
 *  - application: the full application layout for the main content of the app.
 */
export type RouteLayout = 'bare' | 'plain' | 'application'

export interface WebRouteMeta extends RouteMeta {
  title?: string
  authContext?: AuthContext
  patchCleanPath?: boolean
  contextQueryItems?: string[]
  hasSideBar?: boolean
  showAppName?: boolean
  /** Defaults to `application`. */
  layout?: RouteLayout
}
