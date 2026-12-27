import { computed, h, markRaw, unref } from 'vue'
import type { NavTreeContext, NavTreeNode, NavTreeRows } from '@opencloud-eu/web-pkg'
import PageRowActions from '../components/PageRowActions.vue'
import { usePageInsert } from './usePageInsert'
import { usePageReorder } from './usePageReorder'
import { useTreeRefresh } from './useTreeRefresh'

/** Everything a user can do with the pages in a folder tree. Created once per tree. */
export function usePageRows(context: NavTreeContext): NavTreeRows {
  const pageInsert = usePageInsert(context)
  const { getRowProps, takesDrag } = usePageReorder(context)
  useTreeRefresh().registerTree(context)

  return {
    getRowProps: (node) => {
      const rowProps = getRowProps(node)
      return {
        ...rowProps,
        ...pageInsert.getRowProps(node),
        // the line for inserting a page is placed relative to its row
        class: computed(() => `relative ${unref(rowProps.class) ?? ''}`)
      }
    },
    takesDrag,
    actions: markRaw(({ node }: { node: NavTreeNode }) => h(PageRowActions, { node, pageInsert }))
  }
}
