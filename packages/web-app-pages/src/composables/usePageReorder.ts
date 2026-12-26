import { computed, nextTick, ref, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import { dirname, Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  type NavTreeContext,
  type NavTreeNode,
  useMessages,
  useUserStore
} from '@opencloud-eu/web-pkg'
import { arrangePage, PagePosition, placePage } from '../helpers/folderMeta'
import { isPathAtOrBelow } from '../helpers/path'
import { useFolderMeta } from './useFolderMeta'
import { useSubpages } from './useSubpages'

/** how much of a folder counts as its edge, the middle is for dropping something into it */
const folderEdge = 0.25

type DropPosition = PagePosition | 'inside'

/**
 * Lets the user arrange the pages of a folder in the tree: by dragging a page between two others,
 * or with Alt and the arrow keys. Dropped onto the middle of a note it goes below that one.
 * Created once per tree.
 */
export function usePageReorder({ dragItem, getChildren, announce }: NavTreeContext) {
  const { $gettext } = useGettext()
  const userStore = useUserStore()
  const { showErrorMessage } = useMessages()
  const { updateMeta } = useFolderMeta()
  const { canHaveSubpages, nestPage } = useSubpages()

  const indicator = ref<{ spaceId: string; id: string; position: DropPosition } | null>(null)

  function getFolderPath({ resource }: NavTreeNode) {
    return dirname(resource.path) || '/'
  }

  function getSiblings(node: NavTreeNode) {
    return getChildren(node.space, getFolderPath(node)) ?? []
  }

  function canReorder({ parent }: NavTreeNode) {
    return parent?.canUpload?.({ user: userStore.user }) === true
  }

  // folders take drops themselves
  function canNest(dragged: Resource, node: NavTreeNode) {
    const { space, resource } = node
    if (resource.isFolder || isPathAtOrBelow(resource.path, dragged.path)) {
      return false
    }
    // a page of another space has to go through the transfer of the files app
    const isFromSpace = getChildren(space, dirname(dragged.path) || '/')?.some(
      ({ id }) => id === dragged.id
    )
    return !!isFromSpace && canHaveSubpages(node)
  }

  function getPosition(event: DragEvent, node: NavTreeNode): DropPosition | null {
    const dragged = unref(dragItem)
    if (!dragged || dragged.id === node.resource.id || !canReorder(node)) {
      return null
    }
    const middle = canNest(dragged, node) ? 'inside' : null
    if (!getSiblings(node).some(({ id }) => id === dragged.id)) {
      return middle
    }
    const { top, height } = (event.currentTarget as HTMLElement).getBoundingClientRect()
    const offset = (event.clientY - top) / height
    const edge = node.resource.isFolder || middle ? folderEdge : 0.5
    if (offset < edge) {
      return 'before'
    }
    return offset >= 1 - edge ? 'after' : middle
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
      await updateMeta(space, folderPath, (meta) => arrangePage(meta, move, shownIds))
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

  async function nest({ space, resource: target }: NavTreeNode, dragged: Resource) {
    const { name } = dragged
    if (await nestPage(space, dragged, target)) {
      announce($gettext('%{name} moved below %{target}', { name, target: target.name }))
    }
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
    if (position === 'inside') {
      event.preventDefault()
      nest(node, unref(dragItem))
    } else if (position) {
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
        if (position === 'inside') {
          return '!bg-role-secondary-container text-role-on-secondary-container'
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
