import { computed, unref } from 'vue'
import mapValues from 'lodash-es/mapValues'
import type { DragDropTarget } from '@opencloud-eu/design-system/composables'
import type { NavTreeContext, NavTreeNode } from '@opencloud-eu/web-pkg'
import { useNavTreeFiles } from './useNavTreeFiles'

/** What the active extension adds to the rows of a sidebar folder tree. Created once per tree. */
export function useNavTreeRows(context: NavTreeContext) {
  const { navTrees, navTree } = useNavTreeFiles()

  // set up for all of them, an extension can get active while the tree is shown
  const rowsOfTrees = new Map(
    unref(navTrees).map((navTree) => [navTree, navTree.setupRows?.(context)])
  )
  const rows = computed(() => rowsOfTrees.get(unref(navTree)))

  /**
   * The props the extensions add to the row of a node. They are asked for once per node, but only the
   * ones of the active extension have an effect.
   */
  function getRowProps(node: NavTreeNode) {
    const propsOfTrees = new Map(
      [...rowsOfTrees].map(([tree, treeRows]) => [tree, treeRows?.getRowProps?.(node) ?? {}])
    )
    const getActive = (name: string) => propsOfTrees.get(unref(navTree))?.[name]
    const all = Object.assign({}, ...propsOfTrees.values()) as Record<string, unknown>
    return mapValues(all, (value, name) => {
      return typeof value === 'function'
        ? (...args: unknown[]) => (getActive(name) as typeof value)?.(...args)
        : computed(() => unref(getActive(name)))
    })
  }

  /** a drop target that leaves the drags the extension takes to it */
  function withoutTakenDrags(drop: DragDropTarget, node: NavTreeNode): DragDropTarget {
    const isTaken = (event: DragEvent) => !!unref(rows)?.takesDrag?.(event, node)
    return {
      ...drop,
      isAllowed: (event) => !isTaken(event) && drop.isAllowed(event),
      notAllowedMessage: (event) => (isTaken(event) ? '' : (drop.notAllowedMessage?.(event) ?? '')),
      expandsOnDragOver: (event) => !isTaken(event) && !!drop.expandsOnDragOver?.(event)
    }
  }

  return { rows, getRowProps, withoutTakenDrags }
}
