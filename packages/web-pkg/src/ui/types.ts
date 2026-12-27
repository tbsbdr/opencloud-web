import type { Icon } from '@opencloud-eu/design-system/helpers'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { Component, Ref } from 'vue'
import type { RouteLocationRaw } from 'vue-router'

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

/** An entry of the folder trees in the sidebar and the space it is shown in. */
export type NavTreeNode = {
  space: SpaceResource
  /** a folder or file, or the space itself for its root */
  resource: Resource
  /** the folder it is in, none for the root of a space */
  parent?: Resource
}

/** What a folder tree offers an extension that adds something to its rows. */
export type NavTreeContext = {
  /** what gets dragged out of the tree right now */
  dragItem: Ref<Resource | null | undefined>
  /** what the tree shows of a folder, undefined while it is unknown */
  getChildren: (space: SpaceResource, path: string) => Resource[] | undefined
  isExpanded: (node: NavTreeNode) => boolean
  /** loads a folder the trees know again */
  refreshFolder: (space: SpaceResource, path: string) => void
  /** tells screen readers */
  announce: (message: string) => void
}

export type NavTreeRows = {
  /** Attributes and listeners for the row of a node. Gets called once per node. */
  getRowProps?: (node: NavTreeNode) => Record<string, unknown>
  /**
   * Whether the extension takes a drag over the row itself, the tree then leaves it alone. Drags
   * into folders and uploads work without it.
   */
  takesDrag?: (event: DragEvent, node: NavTreeNode) => boolean
  /** Controls at the end of the row, gets the `node`. */
  actions?: Component
}

/** Adds files to the folder trees in the sidebar, which only list folders otherwise. */
export type NavTree = {
  /** The trees load and show files only while this is true, so it has to be reactive. */
  isActive: () => boolean
  isFileListed: (file: Resource) => boolean
  getFileLocation: (node: NavTreeNode) => RouteLocationRaw
  /** Whether the entry is the one open in the main view, undefined leaves that to the tree. */
  isCurrent?: (node: NavTreeNode) => boolean | undefined
  /**
   * Gets everything in a folder before the trees show it, also hidden files, e.g. to read an order
   * from one of them. The trees wait for it.
   */
  onFolderLoaded?: (folder: {
    space: SpaceResource
    path: string
    children: Resource[]
    signal?: AbortSignal
  }) => Promise<void>
  /** Sorts what the trees list of a folder, by default folders come first. Has to be reactive. */
  sort?: (folder: { spaceId: string; path: string }, children: Resource[]) => Resource[]
  /** An emoji in place of the icon of the resource. Has to be reactive. */
  getIcon?: (node: NavTreeNode) => string | undefined
  /** Adds something to the rows of a tree, gets called once in the setup of each tree. */
  setupRows?: (context: NavTreeContext) => NavTreeRows
}
