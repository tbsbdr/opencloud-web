<template>
  <section
    ref="column"
    class="pages-board-column w-64 shrink-0 rounded-xl bg-role-surface-container p-2"
    :class="{ 'outline-2 outline-role-secondary': isDropTarget }"
    :aria-labelledby="headingId"
    tabindex="-1"
    @dragover="onDragover"
    @dragleave="onDragleave"
    @drop="onDrop"
  >
    <h3 :id="headingId" class="m-0 mb-2 flex gap-2 px-1 text-sm font-semibold">
      <span class="truncate" v-text="title" />
      <span class="text-role-on-surface-variant" v-text="files.length" />
    </h3>
    <p v-if="hasFailed" class="m-0 px-1 text-sm" role="alert">
      {{ $gettext('This folder could not be loaded') }}
    </p>
    <ul class="m-0 flex min-h-12 list-none flex-col gap-2 p-0">
      <li
        v-for="file in files"
        :key="file.id"
        class="flex items-center gap-1 rounded-lg border border-role-outline-variant bg-role-surface p-2 text-sm"
        :draggable="canMove(file)"
        @dragstart="onDragstart($event, file)"
        @dragend="emit('drag', null)"
      >
        <page-link
          class="flex-1"
          :space="space"
          :resource="file"
          :icon="meta.pages[file.fileId]?.icon"
          draggable="false"
        />
        <slot v-if="canMove(file)" name="actions" :file="file" />
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, unref, useId, useTemplateRef } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useIsVisible } from '@opencloud-eu/design-system/composables'
import { useAbility, useFilesViewScrollContainer, useUserStore } from '@opencloud-eu/web-pkg'
import PageLink from './PageLink.vue'
import { useFolderFiles } from '../composables/useFolderFiles'

const {
  space,
  folder,
  title,
  resources = undefined,
  dragged = null
} = defineProps<{
  space: SpaceResource
  folder: Resource
  title: string
  /** the contents of the folder if they are known, else they get loaded */
  resources?: Resource[]
  /** the card that gets dragged over the board */
  dragged?: Resource | null
}>()

const emit = defineEmits<{
  (e: 'drag', file: Resource | null): void
  /** the dragged card got dropped here */
  (e: 'take'): void
}>()

const { $gettext } = useGettext()
const userStore = useUserStore()
const ability = useAbility()
const headingId = useId()

// every column is a request, those beyond the edge wait
const { isVisible } = useIsVisible({
  target: useTemplateRef<HTMLElement>('column'),
  root: useFilesViewScrollContainer()
})
const { files, meta, hasFailed } = useFolderFiles({
  space: () => space,
  folder: () => folder,
  known: () => resources,
  isEnabled: () => unref(isVisible)
})

function canMove(file: Resource) {
  return !file.locked && !!file.canBeDeleted?.({ user: userStore.user, ability })
}

const isOver = ref(false)
const canTake = computed(
  () =>
    !!dragged &&
    !!folder.canUpload?.({ user: userStore.user }) &&
    !unref(files).some(({ id }) => id === dragged.id)
)
const isDropTarget = computed(() => unref(isOver) && unref(canTake))

function onDragstart(event: DragEvent, file: Resource) {
  event.dataTransfer.effectAllowed = 'move'
  emit('drag', file)
}
function onDragover(event: DragEvent) {
  if (unref(canTake)) {
    event.preventDefault()
    isOver.value = true
  }
}
function onDragleave(event: DragEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node)) {
    isOver.value = false
  }
}
function onDrop(event: DragEvent) {
  isOver.value = false
  if (unref(canTake)) {
    event.preventDefault()
    emit('take')
  }
}
</script>
