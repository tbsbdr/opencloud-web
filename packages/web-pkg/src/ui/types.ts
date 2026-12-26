import type { Icon } from '@opencloud-eu/design-system/helpers'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { Component } from 'vue'
import type { RouteLocationRaw } from 'vue-router'

export type FolderView = {
  name: string
  label: string
  icon: Icon
  component: Component
  componentAttrs?: () => Record<string, unknown>
}

/** An entry of the folder trees in the sidebar and the space it is shown in. */
export type NavTreeNode = {
  space: SpaceResource
  /** a folder or file, or the space itself for its root */
  resource: Resource
}

/** Adds files to the folder trees in the sidebar, which only list folders otherwise. */
export type NavTree = {
  /** The trees load and show files only while this is true, so it has to be reactive. */
  isActive: () => boolean
  isFileListed: (file: Resource) => boolean
  getFileLocation: (node: NavTreeNode) => RouteLocationRaw
  /** Whether the entry is the one open in the main view, undefined leaves that to the tree. */
  isCurrent?: (node: NavTreeNode) => boolean | undefined
}
