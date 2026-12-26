<!-- shows what tidying up a folder would change, nothing happens before the user confirms -->
<template>
  <div class="flex flex-col gap-4 text-sm">
    <template v-if="!plan">
      <div class="flex items-center gap-2" role="status">
        <oc-spinner size="small" />
        <span v-text="progressText" />
      </div>
      <p
        class="m-0 text-xs text-role-on-surface-variant"
        v-text="
          $gettext(
            'Your AI service gets the text of the pages and the names of the files and folders. Nothing leaves this folder in OpenCloud.'
          )
        "
      />
    </template>
    <p
      v-else-if="!plan.changes.length"
      class="m-0"
      role="status"
      v-text="
        plan.checkedCount
          ? $gettext('Everything is where it belongs.')
          : $gettext('There are no documents to tidy up.')
      "
    />
    <template v-else>
      <p
        class="m-0"
        role="status"
        v-text="$gettext('Nothing has changed yet. Uncheck what should stay where it is.')"
      />
      <div class="flex max-h-100 flex-col gap-4 overflow-y-auto">
        <section v-for="group in groups" :key="group.path">
          <h3 class="m-0 mb-1 flex items-center gap-2 text-sm font-semibold">
            <oc-icon name="folder" fill-type="line" size="small" />
            <span v-text="group.label" />
            <oc-tag v-if="group.isNew" size="small">{{ $gettext('New') }}</oc-tag>
            <oc-tag v-if="group.becomesShared" class="tidy-up-shared" size="small">
              <oc-icon name="group" fill-type="line" size="small" />
              <span v-text="$gettext('Others can see it')" />
            </oc-tag>
          </h3>
          <ul class="oc-list m-0 ps-6">
            <li v-for="change in group.changes" :key="change.resource.id" class="py-1">
              <oc-checkbox
                :model-value="selectedIds.includes(change.resource.id)"
                :label="getLabel(change)"
                @update:model-value="select(change.resource.id, $event)"
              />
            </li>
          </ul>
        </section>
      </div>
    </template>
    <p v-if="limitText" class="m-0" v-text="limitText" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, unref, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { SpaceResource } from '@opencloud-eu/web-client'
import type { Modal } from '@opencloud-eu/web-pkg'
import { useAiSettings } from '../composables/useAiSettings'
import { useTidyUp } from '../composables/useTidyUp'
import { type TidyUpPlan, useTidyUpPlan } from '../composables/useTidyUpPlan'
import type { TidyUpChange } from '../helpers/tidyUp'

const { space, path } = defineProps<{
  modal: Modal
  space: SpaceResource
  /** the folder to tidy up, `/` for the whole space */
  path: string
}>()
const emit = defineEmits<{
  (e: 'cancel'): void
  (e: 'update:confirmDisabled', value: boolean): void
}>()

const { $gettext } = useGettext()
const { showAiError } = useAiSettings()
const { createPlan } = useTidyUpPlan()
const { applyChanges } = useTidyUp()

const plan = shallowRef<TidyUpPlan | null>(null)
const doneCount = ref(0)
const count = ref(0)
const selectedIds = ref<string[]>([])
watch(selectedIds, (ids) => emit('update:confirmDisabled', !ids.length))

const progressText = computed(() =>
  unref(count)
    ? $gettext('Checked %{done} of %{count} files …', {
        done: `${unref(doneCount)}`,
        count: `${unref(count)}`
      })
    : $gettext('Looking at the folders …')
)
const limitText = computed(() => {
  if (!unref(plan)) {
    return ''
  }
  const { checkedCount, totalCount, isComplete } = unref(plan)
  if (totalCount > checkedCount) {
    return $gettext('Only the first %{checked} of %{total} files were checked.', {
      checked: `${checkedCount}`,
      total: `${totalCount}`
    })
  }
  return isComplete ? '' : $gettext('There are too many folders, some were not checked.')
})

const groups = computed(() =>
  [...Map.groupBy(unref(plan).changes, ({ folderPath }) => folderPath)].map(
    ([folderPath, changes]) => ({
      path: folderPath,
      label:
        folderPath.slice(path.length).split('/').filter(Boolean).join(' › ') || $gettext('Here'),
      isNew: !changes[0].folder,
      becomesShared: changes.some(({ becomesShared }) => becomesShared),
      changes
    })
  )
)
function getLabel({ resource, name }: TidyUpChange) {
  return name === resource.name ? name : `${resource.name} → ${name}`
}

function select(id: string, isSelected: boolean) {
  const others = unref(selectedIds).filter((other) => other !== id)
  selectedIds.value = isSelected ? [...others, id] : others
}

const abortController = new AbortController()
onBeforeUnmount(() => abortController.abort())
onMounted(async () => {
  const { signal } = abortController
  try {
    const result = await createPlan(space, path, {
      signal,
      onProgress: (newDoneCount, newCount) => {
        doneCount.value = newDoneCount
        count.value = newCount
      }
    })
    plan.value = result
    // the user has to choose what others get to see
    selectedIds.value = result.changes
      .filter(({ becomesShared }) => !becomesShared)
      .map(({ resource }) => resource.id)
  } catch (error) {
    if (!signal.aborted) {
      showAiError(error)
      emit('cancel')
    }
  }
})

function onConfirm() {
  const ids = unref(selectedIds)
  return applyChanges(
    space,
    unref(plan).changes.filter(({ resource }) => ids.includes(resource.id))
  )
}
defineExpose({ onConfirm })
</script>
