import type { Icon } from '@opencloud-eu/design-system/helpers'
import type { SpaceResource } from '@opencloud-eu/web-client'
import { Component } from 'vue'

export type FolderView = {
  name: string
  label: string
  icon: Icon
  /**
   * Whether the view can show the given space, defaults to always. Where it can't, it isn't offered
   * and the default view shows up for users who prefer it.
   */
  isAvailable?: (options: { space?: SpaceResource }) => boolean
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
}
