<template>
  <oc-tree
    v-bind="$attrs"
    :data="nodes"
    :get-id="getKey"
    :get-children="getChildren"
    :load-children="loadChildren"
    :expanded="expandedKeys"
    :item-props="getItemProps"
    @expand="setExpanded($event, true)"
    @collapse="setExpanded($event, false)"
  >
    <template #item="{ node }">
      <span
        v-if="navTree?.getIcon?.(node)"
        class="size-5 shrink-0 text-center leading-5"
        aria-hidden="true"
        v-text="navTree.getIcon(node)"
      />
      <resource-icon v-else :resource="node.resource" size-class="size-5" class="shrink-0" />
      <span class="truncate" :title="node.resource.name" v-text="node.resource.name" />
    </template>
    <template #itemActions="{ node }">
      <component :is="rows.actions" v-if="rows?.actions" :node="node" />
    </template>
  </oc-tree>
  <oc-hidden-announcer ref="announcer" />
  <Teleport v-if="dragItem" to="body">
    <resource-ghost-element ref="ghostElement" :preview-items="[dragItem]" />
  </Teleport>
</template>

<script setup lang="ts">
import { computed, unref, useTemplateRef } from 'vue'
import { OcHiddenAnnouncer } from '@opencloud-eu/design-system/components'
import type { TreeItemPropsGetter, TreeLoadReason } from '@opencloud-eu/design-system/helpers'
import { isSpaceResource, Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  createFileRouteOptions,
  createLocationSpaces,
  ResourceGhostElement,
  ResourceIcon,
  useResourceDragSource,
  NavTreeNode
} from '@opencloud-eu/web-pkg'
import { useSidebarNavTreeStore } from '../../composables/piniaStores'
import {
  useNavTreeDrop,
  useNavTreeFiles,
  useNavTreeLoader,
  useNavTreeRows
} from '../../composables/sidebarNavTree'
import { getNavTreeNodeKey } from '../../helpers/sidebarNavTree'
import { navTreeDragDataType } from '../../helpers/sidebarNavTreeDrop'

defineOptions({ inheritAttrs: false })

const { roots } = defineProps<{
  /** the folders of the first level, or the roots of spaces */
  roots: NavTreeNode[]
}>()

const navTreeStore = useSidebarNavTreeStore()
const { loadFolders, refreshFolder } = useNavTreeLoader()
const { getDropTarget } = useNavTreeDrop()
const { navTree } = useNavTreeFiles()
const { dragItem, startDrag } = useResourceDragSource()
const announcer = useTemplateRef<InstanceType<typeof OcHiddenAnnouncer>>('announcer')
const { rows, getRowProps, withoutTakenDrags } = useNavTreeRows({
  dragItem,
  getChildren: (space, path) => navTreeStore.getFolders(getNavTreeNodeKey(space.id, path)),
  isExpanded: (node) => navTreeStore.isExpanded(getKey(node)),
  refreshFolder,
  announce: (message) => unref(announcer)?.announce(message)
})

// a folder keeps its node as long as it stays in its space, so the tree knows it is the same one
const knownNodes = new WeakMap<Resource, NavTreeNode>()

function toNode(space: SpaceResource, resource: Resource, parent?: Resource) {
  let node = knownNodes.get(resource)
  if (node?.space !== space) {
    node = { space, resource, parent }
    knownNodes.set(resource, node)
  }
  return node
}

function getKey({ space, resource }: NavTreeNode) {
  return getNavTreeNodeKey(space.id, resource.path)
}

// the folders stay in the store, the ones below a node are in the space of the node
function getChildren(node: NavTreeNode) {
  return navTreeStore
    .getFolders(getKey(node))
    ?.map((folder) => toNode(node.space, folder, node.resource))
}

const nodes = computed(() =>
  roots.map(({ space, resource, parent }) => toNode(space, resource, parent))
)
const expandedKeys = computed(() => [...navTreeStore.expandedKeys])

// the store keeps the expanded folders of all trees, also while a tree isn't shown
function setExpanded(node: NavTreeNode, expanded: boolean) {
  navTreeStore.setExpanded(getKey(node), expanded)
}

// the tree asks whenever a folder gets shown expanded, so nothing stale shows up, and aborts what
// it doesn't need any more. the folders go into the store.
function loadChildren(
  node: NavTreeNode,
  { reason, signal }: { reason: TreeLoadReason; signal: AbortSignal }
) {
  // only a load the user asked for tells about failing
  return loadFolders(node.space, node.resource.path, {
    notifyOnFailure: reason === 'expand',
    signal
  })
}

function isDragged(resource: Resource) {
  const dragged = unref(dragItem)
  return !!dragged && dragged.id === resource.id
}

function getRoute(space: SpaceResource, resource: Resource) {
  const { path, fileId } = resource
  return createLocationSpaces(
    'files-spaces-generic',
    createFileRouteOptions(space, { path, fileId })
  )
}

function onDragStart(event: DragEvent, resource: Resource) {
  // only the row itself is a drag source, like the rows of a resource view
  if (event.target !== event.currentTarget) {
    event.preventDefault()
    return
  }
  startDrag(event, { item: resource, resources: [resource], dataType: navTreeDragDataType })
}

function isCurrent(node: NavTreeNode) {
  const { space, resource } = node
  return unref(navTree)?.isCurrent?.(node) ?? navTreeStore.isCurrentLocation(space, resource.path)
}

// files have nothing below them and take no drops
function getFileItemProps(node: NavTreeNode): ReturnType<TreeItemPropsGetter<NavTreeNode>> {
  return {
    ...getRowProps(node),
    to: unref(navTree).getFileLocation(node),
    isExpandable: false,
    isCurrent: computed(() => isCurrent(node)),
    draggable: true,
    onDragstart: (event: DragEvent) => onDragStart(event, node.resource)
  }
}

// called once per node. what changes is computed, so a change only concerns the nodes it changes.
function getItemProps(node: NavTreeNode): ReturnType<TreeItemPropsGetter<NavTreeNode>> {
  const { space, resource } = node
  if (!isSpaceResource(resource) && !resource.isFolder) {
    return getFileItemProps(node)
  }
  const key = getKey(node)
  const areFoldersKnown = computed(() => navTreeStore.areFoldersKnown(key))
  const drop = withoutTakenDrags(getDropTarget(node), node)
  return {
    ...getRowProps(node),
    to: getRoute(space, resource),
    isExpandable: computed(() => !unref(areFoldersKnown) || navTreeStore.hasFolders(key)),
    // the chevron stays for folders without subfolders, they just aren't parents in the tree
    hasToggle: true,
    // the first load shows a loading state, later ones refresh the known folders silently
    isLoading: computed(() => navTreeStore.isLoading(key) && !unref(areFoldersKnown)),
    isCurrent: computed(() => isCurrent(node)),
    // not for its own drag, which starts on it
    drop: computed(() => (isDragged(resource) ? undefined : drop)),
    // folders can be dragged onto the folders and roots of the trees, the roots of spaces stay
    draggable: !isSpaceResource(resource),
    onDragstart: (event: DragEvent) => onDragStart(event, resource)
  }
}
</script>
