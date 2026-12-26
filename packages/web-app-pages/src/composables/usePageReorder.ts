import { computed, nextTick, ref, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import { dirname, SpaceResource } from '@opencloud-eu/web-client'
import {
  type NavTreeContext,
  type NavTreeNode,
  useMessages,
  useUserStore
} from '@opencloud-eu/web-pkg'
import { PagePosition, placePage } from '../helpers/folderMeta'
import { useFolderMeta } from './useFolderMeta'

/** how much of a folder counts as its edge, the middle is for dropping something into it */
const folderEdge = 0.25

/**
 * Lets the user arrange the pages of a folder in the tree: by dragging a page between two others,
 * or with Alt and the arrow keys. Created once per tree.
 */
export function usePageReorder({ dragItem, getChildren, announce }: NavTreeContext) {
  const { $gettext } = useGettext()
  const userStore = useUserStore()
  const { showErrorMessage } = useMessages()
  const { updateMeta } = useFolderMeta()

  const indicator = ref<{ spaceId: string; id: string; position: PagePosition } | null>(null)

  function getFolderPath({ resource }: NavTreeNode) {
    return dirname(resource.path) || '/'
  }

  function getSiblings(node: NavTreeNode) {
    return getChildren(node.space, getFolderPath(node)) ?? []
  }

  function canReorder({ parent }: NavTreeNode) {
    return parent?.canUpload?.({ user: userStore.user }) === true
  }

  function getPosition(event: DragEvent, node: NavTreeNode): PagePosition | null {
    const draggedId = unref(dragItem)?.id
    if (!draggedId || draggedId === node.resource.id || !canReorder(node)) {
      return null
    }
    if (!getSiblings(node).some(({ id }) => id === draggedId)) {
      return null
    }
    const { top, height } = (event.currentTarget as HTMLElement).getBoundingClientRect()
    const offset = (event.clientY - top) / height
    const edge = node.resource.isFolder ? folderEdge : 0.5
    if (offset < edge) {
      return 'before'
    }
    return offset >= 1 - edge ? 'after' : null
  }

  async function movePage(
    space: SpaceResource,
    folderPath: string,
    move: { id: string; name: string; targetId: string; position: PagePosition },
    shownIds: string[]
  ) {
    const ids = placePage(shownIds, move.id, move.targetId, move.position)
    announce(
      $gettext('%{name} moved to position %{position} of %{count}', {
        name: move.name,
        position: (ids.indexOf(move.id) + 1).toString(),
        count: ids.length.toString()
      })
    )
    try {
      await updateMeta(space, folderPath, (meta) => {
        // pages without a place so far get the one where the user sees them
        const known = [...meta.order, ...shownIds.filter((id) => !meta.order.includes(id))]
        meta.order = placePage(known, move.id, move.targetId, move.position)
      })
    } catch (error) {
      console.error(error)
      showErrorMessage({ title: $gettext('Failed to save the order'), errors: [error] })
    }
  }

  function moveNextTo(node: NavTreeNode, id: string, targetId: string, position: PagePosition) {
    const siblings = getSiblings(node)
    const { name } = siblings.find(({ fileId }) => fileId === id)
    const shownIds = siblings.map(({ fileId }) => fileId)
    return movePage(node.space, getFolderPath(node), { id, name, targetId, position }, shownIds)
  }

  function onDragover(event: DragEvent, node: NavTreeNode) {
    const position = getPosition(event, node)
    if (position) {
      event.preventDefault()
    }
    indicator.value = position && { spaceId: node.space.id, id: node.resource.id, position }
  }

  function onDragleave(event: DragEvent) {
    if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node)) {
      indicator.value = null
    }
  }

  function onDrop(event: DragEvent, node: NavTreeNode) {
    const position = getPosition(event, node)
    indicator.value = null
    if (position) {
      event.preventDefault()
      const { fileId } = getSiblings(node).find(({ id }) => id === unref(dragItem).id)
      moveNextTo(node, fileId, node.resource.fileId, position)
    }
  }

  async function onKeydown(event: KeyboardEvent, node: NavTreeNode) {
    const isUp = event.key === 'ArrowUp'
    const hasOtherModifier = event.ctrlKey || event.metaKey || event.shiftKey
    if (!event.altKey || hasOtherModifier || (!isUp && event.key !== 'ArrowDown')) {
      return
    }
    if (!canReorder(node)) {
      return
    }
    event.preventDefault()
    const siblings = getSiblings(node)
    const index = siblings.findIndex(({ fileId }) => fileId === node.resource.fileId)
    const target = siblings[isUp ? index - 1 : index + 1]
    if (index === -1 || !target) {
      return
    }
    moveNextTo(node, node.resource.fileId, target.fileId, isUp ? 'before' : 'after')
    // an element loses the focus when it moves
    const item = event.target as HTMLElement
    await nextTick()
    item.focus()
  }

  /** attributes and listeners for the row of a node */
  function getRowProps(node: NavTreeNode) {
    if (!node.parent) {
      return {}
    }
    return {
      class: computed(() => {
        const { spaceId, id, position } = unref(indicator) ?? {}
        if (!unref(dragItem) || spaceId !== node.space.id || id !== node.resource.id) {
          return ''
        }
        return position === 'before'
          ? 'shadow-[inset_0_2px_0_var(--oc-role-on-surface)]'
          : 'shadow-[inset_0_-2px_0_var(--oc-role-on-surface)]'
      }),
      onDragover: (event: DragEvent) => onDragover(event, node),
      onDragleave,
      onDrop: (event: DragEvent) => onDrop(event, node),
      onKeydown: (event: KeyboardEvent) => onKeydown(event, node)
    }
  }

  return {
    getRowProps,
    takesDrag: (event: DragEvent, node: NavTreeNode) => !!getPosition(event, node)
  }
}
