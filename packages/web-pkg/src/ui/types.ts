import type { Icon } from '@opencloud-eu/design-system/helpers'
import type { Resource } from '@opencloud-eu/web-client'
import { Component } from 'vue'

export type FolderView = {
  name: string
  label: string
  icon: Icon
  component: Component
  componentAttrs?: () => Record<string, unknown>
  /**
   * How the view sits in the page:
   *  - list (default): it lists the resources, together with a header, the readme, a pagination and
   *    the actions of the app bar.
   *  - full: it gets all the space below the breadcrumbs and scrolls itself. It is there for empty
   *    folders and while a folder loads (`isLoading`) as well, and it handles dropped and pasted
   *    files itself.
   */
  layout?: 'list' | 'full'
  /**
   * Gets called before the user switches to another view, e.g. to save. Resolves to false if the
   * view has to stay. Navigations are up to the route guards of the component.
   */
  confirmLeave?: () => Promise<boolean>
  /**
   * The file the view shows in place of the folder, it then ends the breadcrumbs and the document
   * title. Has to be reactive.
   */
  getOpenFile?: () => Resource | undefined
  /**
   * Query items of the route that only matter to the view, e.g. for the open file. The breadcrumbs
   * leave them out.
   */
  queryItems?: string[]
  /** Buttons of the view in the app bar, next to the view options. */
  controls?: Component
}
