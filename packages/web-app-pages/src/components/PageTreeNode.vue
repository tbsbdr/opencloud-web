<template>
  <!-- a nested list of links, not an ARIA tree: that would need arrow key navigation -->
  <ul class="pages-tree">
    <li v-for="item in items" :key="item.fileId">
      <div
        class="pages-tree-row"
        :class="{ active: isActive(item), ['drop-' + dropHint(item)]: !!dropHint(item) }"
        :style="{ paddingInlineStart: `${8 + depth * 16}px` }"
        :draggable="true"
        @dragstart="onDragStart($event, item)"
        @dragover.prevent="onDragOver($event, item)"
        @dragleave="dropOn = null"
        @drop.prevent="onDrop(item)"
      >
        <button
          v-if="item.isFolder"
          class="pages-tree-caret"
          :aria-expanded="isOpen(item)"
          :aria-label="isOpen(item) ? $gettext('Collapse') : $gettext('Expand')"
          @click="toggle(item)"
        >
          <oc-icon :name="isOpen(item) ? 'arrow-down-s' : 'arrow-right-s'" size="small" />
        </button>
        <span v-else class="pages-tree-caret" />
        <router-link
          v-if="isPage(item) || item.isFolder"
          class="pages-tree-link"
          :to="linkFor(item)"
          :aria-current="isActive(item) ? 'page' : undefined"
          :title="$gettext('Alt+Up/Down to reorder')"
          @keydown.alt.up.prevent="emitMove(item, -1)"
          @keydown.alt.down.prevent="emitMove(item, 1)"
        >
          <span class="pages-tree-icon" aria-hidden="true">
            <template v-if="meta.pages[item.fileId]?.icon">{{
              meta.pages[item.fileId].icon
            }}</template>
            <oc-icon
              v-else
              :name="item.isFolder ? 'folder' : 'file-text'"
              fill-type="line"
              size="small"
            />
          </span>
          <span class="pages-tree-label">{{ pageTitle(item.name) }}</span>
        </router-link>
        <a v-else class="pages-tree-link pages-tree-file" :href="filesLink(item)">
          <oc-icon name="attachment-2" size="small" class="pages-tree-icon" />
          <span class="pages-tree-label">{{ item.name }}</span>
        </a>
        <button
          v-if="isPage(item) || item.isFolder"
          class="pages-tree-add"
          :aria-label="$gettext('Add subpage to %{name}', { name: pageTitle(item.name) })"
          @click="$emit('add-subpage', item)"
        >
          <oc-icon name="add" size="small" />
        </button>
      </div>
      <page-tree-node
        v-if="item.isFolder && isOpen(item)"
        :space="space"
        :drive-alias="driveAlias"
        :folder="item.path"
        :current-path="currentPath"
        :depth="depth + 1"
        @add-subpage="$emit('add-subpage', $event)"
        @move="$emit('move', $event)"
        @move-by="$emit('move-by', $event)"
      />
    </li>
  </ul>
</template>

<script setup lang="ts">
import { ref, unref, watch } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { FolderMeta, INDEX_FILE, emptyMeta, pageTitle } from '../composables/pageTree'
import { dragState, isPage, treeVersion, usePagesFs } from '../composables/usePagesFs'

const props = withDefaults(
  defineProps<{
    space: SpaceResource
    driveAlias: string
    folder: string
    currentPath: string
    depth?: number
  }>(),
  { depth: 0 }
)
const emit = defineEmits<{
  (e: 'add-subpage', item: Resource): void
  (
    e: 'move',
    value: { node: Resource; target: Resource; position: 'before' | 'after' | 'inside' }
  ): void
  (e: 'move-by', value: { node: Resource; delta: -1 | 1 }): void
}>()

const { listFolder } = usePagesFs()
const items = ref<Resource[]>([])
const meta = ref<FolderMeta>(emptyMeta())
// open folders on the way to the current page
const open = ref(new Set<string>())
const dropOn = ref<{ id: string; position: 'before' | 'after' | 'inside' } | null>(null)

async function load(stale: () => boolean) {
  const result = await listFolder(props.space, props.folder).catch((): null => null)
  if (!result || stale()) {
    return
  }
  items.value = result.items
  meta.value = result.meta
  result.items
    .filter(
      (r) => r.isFolder && (props.currentPath + '/').startsWith(r.path.replace(/\/$/, '') + '/')
    )
    .forEach((r) => open.value.add(r.fileId))
}
watch(
  () => [props.folder, props.currentPath, unref(treeVersion)],
  (_new, _old, onCleanup) => {
    // only the latest listing counts when several changes come in quick succession
    let stale = false
    onCleanup(() => (stale = true))
    load(() => stale)
  },
  { immediate: true }
)

function isOpen(item: Resource) {
  return open.value.has(item.fileId)
}
function toggle(item: Resource) {
  isOpen(item) ? open.value.delete(item.fileId) : open.value.add(item.fileId)
}
function isActive(item: Resource) {
  const p = props.currentPath
  return p === item.path || p === `${item.path.replace(/\/$/, '')}/${INDEX_FILE}`
}
function linkFor(item: Resource) {
  return { name: 'pages', params: { driveAliasAndItem: props.driveAlias + item.path } }
}
function filesLink(item: Resource) {
  const dir = item.path.slice(0, item.path.lastIndexOf('/'))
  return `/files/spaces/${props.driveAlias}${dir}`
}
function emitMove(node: Resource, delta: -1 | 1) {
  emit('move-by', { node, delta })
}

// Drag and drop: upper quarter = before, lower quarter = after, middle = inside.
function onDragStart(e: DragEvent, item: Resource) {
  dragState.node = item
  e.dataTransfer?.setData('text/plain', item.fileId)
}
function onDragOver(e: DragEvent, item: Resource) {
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const y = (e.clientY - box.top) / box.height
  const canNest = item.isFolder || isPage(item)
  dropOn.value = {
    id: item.fileId,
    position: y < 0.25 || !canNest ? (y < 0.5 ? 'before' : 'after') : y > 0.75 ? 'after' : 'inside'
  }
}
function dropHint(item: Resource) {
  return dropOn.value?.id === item.fileId ? dropOn.value.position : ''
}
function onDrop(target: Resource) {
  const node = dragState.node
  const position = dropOn.value?.position || 'after'
  dropOn.value = null
  dragState.node = null
  if (node && node.fileId !== target.fileId) {
    emit('move', { node, target, position })
  }
}
</script>

<style scoped>
.pages-tree {
  list-style: none;
  margin: 0;
  padding: 0;
}
.pages-tree-row {
  display: flex;
  align-items: center;
  gap: 2px;
  border-radius: 8px;
  min-height: 32px;
  border: 1px solid transparent;
}
.pages-tree-row:hover {
  background: var(--oc-role-surface-container-high, #eef1f2);
}
.pages-tree-row.active {
  background: var(--oc-role-surface, #fff);
  border-color: var(--oc-role-outline-variant, #dbe4e8);
  font-weight: 600;
}
.pages-tree-row.drop-inside {
  background: var(--oc-role-secondary-container, #cfe6f1);
}
.pages-tree-row.drop-before {
  box-shadow: inset 0 2px 0 var(--oc-role-secondary, #20434f);
}
.pages-tree-row.drop-after {
  box-shadow: inset 0 -2px 0 var(--oc-role-secondary, #20434f);
}
.pages-tree-caret,
.pages-tree-add {
  border: 0;
  background: transparent;
  width: 22px;
  height: 22px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: inherit;
  flex: none;
}
.pages-tree-add {
  opacity: 0;
  margin-inline-end: 4px;
}
.pages-tree-row:hover .pages-tree-add,
.pages-tree-add:focus-visible {
  opacity: 1;
}
.pages-tree-link {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  color: inherit;
  text-decoration: none;
  padding: 5px 0;
}
.pages-tree-file {
  opacity: 0.75;
}
.pages-tree-icon {
  width: 18px;
  text-align: center;
  flex: none;
  display: inline-flex;
  justify-content: center;
}
.pages-tree-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
