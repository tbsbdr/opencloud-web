import type { Icon } from '@opencloud-eu/design-system/helpers'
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
}
