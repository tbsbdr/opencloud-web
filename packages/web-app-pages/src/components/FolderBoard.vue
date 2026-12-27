<!-- the folder and its subfolders are the columns, moving a card moves the file -->
<template>
  <div ref="board" class="flex items-start gap-4 overflow-x-auto p-0.5 pb-2">
    <board-column
      v-for="column in columns"
      :key="column.folder.id"
      :space="space"
      :folder="column.folder"
      :title="column.title"
      :resources="column.folder.id === folder.id ? items : undefined"
      :dragged="dragged"
      @drag="dragged = $event"
      @take="move(dragged, column.folder)"
    >
      <template #actions="{ file }">
        <move-card-menu
          v-if="getTargets(column.folder).length"
          :file="file"
          :targets="getTargets(column.folder)"
          @move="moveWithMenu(file, $event)"
        />
      </template>
    </board-column>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, unref, useTemplateRef } from 'vue'
import { useGettext } from 'vue3-gettext'
import { HttpError, type Resource, type SpaceResource } from '@opencloud-eu/web-client'
import {
  getVaultClaim,
  useExtensionRegistry,
  useMessages,
  useUserStore
} from '@opencloud-eu/web-pkg'
import BoardColumn from './BoardColumn.vue'
import MoveCardMenu from './MoveCardMenu.vue'
import { usePageFiles } from '../composables/usePageFiles'
import type { FolderMeta } from '../helpers/folderMeta'

const { space, folder, items } = defineProps<{
  space: SpaceResource
  /** the open folder */
  folder: Resource
  /** what is in it */
  items: Resource[]
  meta: Readonly<FolderMeta>
}>()

const { $gettext } = useGettext()
const userStore = useUserStore()
const extensionRegistry = useExtensionRegistry()
const { showErrorMessage } = useMessages()
const { movePage } = usePageFiles()

const dragged = shallowRef<Resource | null>(null)

// moving something into or out of a vault is more than a move, it has to be encrypted
function getVaultRoot({ path }: Resource) {
  return getVaultClaim(extensionRegistry, space, path)?.vaultRoot
}
const columns = computed(() => [
  { folder, title: $gettext('In this folder') },
  ...items
    .filter((item) => item.isFolder && getVaultRoot(item) === getVaultRoot(folder))
    .map((item) => ({ folder: item, title: item.name }))
])

function getTargets(source: Resource) {
  return unref(columns).filter(
    (column) =>
      column.folder.id !== source.id && column.folder.canUpload?.({ user: userStore.user })
  )
}

// the menu disappears together with the card, the focus goes along to the other column
const board = useTemplateRef<HTMLElement>('board')
async function moveWithMenu(file: Resource, target: Resource) {
  await move(file, target)
  const index = unref(columns).findIndex(({ folder: { id } }) => id === target.id)
  const { activeElement } = document
  if (activeElement === document.body || unref(board)?.contains(activeElement)) {
    unref(board)?.querySelectorAll<HTMLElement>('.pages-board-column')[index]?.focus()
  }
}

async function move(file: Resource, target: Resource) {
  dragged.value = null
  try {
    await movePage(space, file, target)
  } catch (error) {
    if (error instanceof HttpError && error.statusCode === 412) {
      showErrorMessage({
        title: $gettext('Page could not be moved'),
        desc: $gettext('"%{name}" already exists in "%{folder}"', {
          name: file.name,
          folder: target.name
        })
      })
      return
    }
    console.error(error)
    showErrorMessage({ title: $gettext('Page could not be moved'), errors: [error] })
  }
}
</script>
