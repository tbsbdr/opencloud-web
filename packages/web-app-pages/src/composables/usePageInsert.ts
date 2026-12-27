import { computed, ref, unref } from 'vue'
import type { Resource } from '@opencloud-eu/web-client'
import { type NavTreeContext, type NavTreeNode, useUserStore } from '@opencloud-eu/web-pkg'
import type { PagePosition } from '../helpers/folderMeta'

/** how much of a row counts as its edge */
const rowEdge = 0.3

export interface PagePlace {
  /** the page next to which a new one goes, in the same folder */
  target: Resource
  position: PagePosition
  /** the folder as the user sees it */
  siblings: Resource[]
}

/**
 * Offers to insert a page below a row while the mouse is at the lower edge of it. Created once per
 * tree.
 */
export function usePageInsert({
  dragItem,
  getChildren,
  isExpanded
}: Pick<NavTreeContext, 'dragItem' | 'getChildren' | 'isExpanded'>) {
  const userStore = useUserStore()
  const activeNode = ref<{ spaceId: string; id: string } | null>(null)

  function isActive({ space, resource }: NavTreeNode) {
    const { spaceId, id } = unref(activeNode) ?? {}
    return spaceId === space.id && id === resource.id
  }

  /** Where a page inserted right below the row goes, null if there can't be one. */
  function getPlace(node: NavTreeNode): PagePlace | null {
    const { space, resource, parent } = node
    // right below an expanded folder is its first page
    const children = isExpanded(node) ? (getChildren(space, resource.path || '/') ?? []) : []
    const folder = children.length ? resource : parent
    if (folder?.canUpload?.({ user: userStore.user }) !== true) {
      return null
    }
    return children.length
      ? { target: children[0], position: 'before', siblings: children }
      : { target: resource, position: 'after', siblings: getChildren(space, parent.path) ?? [] }
  }

  function onMousemove(event: MouseEvent, node: NavTreeNode) {
    const { top, height } = (event.currentTarget as HTMLElement).getBoundingClientRect()
    const offset = (event.clientY - top) / height
    if (offset >= 1 - rowEdge) {
      activeNode.value = { spaceId: node.space.id, id: node.resource.id }
      return
    }
    // the button reaches into the row below, it stays there. it is part of its own row, so the
    // mouse is past the lower edge of that one while on it.
    if (offset > rowEdge || isActive(node)) {
      activeNode.value = null
    }
  }

  function onMouseleave(event: MouseEvent) {
    if (!(event.relatedTarget as Element | null)?.closest?.('[role="tree"]')) {
      activeNode.value = null
    }
  }

  /** listeners for the row of a node */
  function getRowProps(node: NavTreeNode) {
    return { onMousemove: (event: MouseEvent) => onMousemove(event, node), onMouseleave }
  }

  function hide() {
    activeNode.value = null
  }

  /** the place next to the row, as long as the insert button has to show up there */
  function useShownPlace(getNode: () => NavTreeNode) {
    return computed(() => (!unref(dragItem) && isActive(getNode()) ? getPlace(getNode()) : null))
  }

  return { getRowProps, useShownPlace, hide }
}
