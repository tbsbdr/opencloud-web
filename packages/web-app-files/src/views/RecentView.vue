<template>
  <div class="flex w-full">
    <files-view-wrapper>
      <app-bar :breadcrumbs="breadcrumbs" :has-view-options="false">
        <template #actions>
          <recent-type-filter v-model="selectedType" />
        </template>
      </app-bar>
      <app-loading-spinner v-if="isLoading" />
      <no-content-message v-else-if="!recentResources.length" icon="time">
        <template #message>
          <span
            v-text="selectedType ? $gettext('No results found') : $gettext('Nothing here yet')"
          />
        </template>
        <template #callToAction>
          <span
            v-text="
              selectedType
                ? $gettext('Try another type')
                : $gettext('What you open, edit or upload will show up here')
            "
          />
        </template>
      </no-content-message>
      <template v-else>
        <h2
          class="mx-4 mt-4 mb-1 text-sm font-semibold text-role-on-surface-variant"
          v-text="$gettext('Continue where you left off')"
        />
        <resource-tiles
          :resources="tiles"
          :is-selectable="false"
          :view-size="2"
          class="files-recent-tiles"
          @file-click="triggerDefaultAction"
          @item-visible="showPreview"
          @item-hidden="dropPreview"
          @update:selected-ids="selectedResourcesIds = $event"
        >
          <template #additionalResourceContent="{ resource }">
            <span
              class="block truncate text-sm text-role-on-surface-variant"
              :title="getDescription(resource)"
              v-text="getDescription(resource)"
            />
          </template>
          <template #contextMenu="{ resource }">
            <context-actions
              v-if="isResourceInSelection(resource)"
              :action-options="{ space: getMatchingSpace(resource), resources: selectedResources }"
            />
          </template>
        </resource-tiles>
        <section
          v-for="{ period, title, resources } in groups"
          :key="period"
          class="files-recent-list"
        >
          <h2
            class="mx-2 mt-4 mb-1 text-sm font-semibold text-role-on-surface-variant"
            v-text="title"
          />
          <resource-table
            :id="`files-recent-${period}`"
            :aria-label="title"
            :has-header="false"
            :resources="resources"
            :sort-fields="[]"
            :fields-displayed="['name']"
            :are-paths-displayed="true"
            :is-selectable="false"
            :show-rename-quick-action="false"
            @file-click="triggerDefaultAction"
            @item-visible="showPreview"
            @update:selected-ids="selectedResourcesIds = $event"
          >
            <template #quickActions="{ resource }">
              <span
                class="me-2 text-sm text-role-on-surface-variant"
                v-text="getDescription(resource)"
              />
            </template>
            <template #contextMenu="{ resource }">
              <context-actions
                v-if="isResourceInSelection(resource)"
                :action-options="{
                  space: getMatchingSpace(resource),
                  resources: selectedResources
                }"
              />
            </template>
          </resource-table>
        </section>
      </template>
    </files-view-wrapper>
    <file-side-bar :space="selectedResourceSpace" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import { DateTime } from 'luxon'
import {
  AppBar,
  AppLoadingSpinner,
  ContextActions,
  createLocationSpaces,
  FileSideBar,
  FolderViewModeConstants,
  formatRelativeDateFromDateTime,
  NoContentMessage,
  queryItemAsString,
  ResourceTable,
  ResourceTiles,
  useFileActions,
  useGetMatchingSpace,
  useKeyboardActions,
  useLoadPreview,
  useMessages,
  useResourcesStore,
  useRouter,
  useRouteQuery,
  useSelectedResources,
  useSpacesStore
} from '@opencloud-eu/web-pkg'
import type { Resource } from '@opencloud-eu/web-client'
import { useIsMobile } from '@opencloud-eu/design-system/composables'
import FilesViewWrapper from '../components/FilesViewWrapper.vue'
import RecentTypeFilter from '../components/Recent/RecentTypeFilter.vue'
import { useKeyboardFileActions, useKeyboardFileNavigation } from '../composables/keyboardActions'
import { RecentResources, useRecentResources } from '../composables/recent'
import { getRecentPeriod, getRecentType, RecentPeriod, RecentType } from '../helpers/recent'

const language = useGettext()
const { $gettext, $ngettext } = language
const { isMobile } = useIsMobile()
const router = useRouter()
const spacesStore = useSpacesStore()
const { showErrorMessage } = useMessages()
const resourcesStore = useResourcesStore()
const { getMatchingSpace } = useGetMatchingSpace()
const { triggerDefaultAction } = useFileActions()
const { loadTask, loadOlderTask } = useRecentResources()
const { selectedResources, selectedResourcesIds, selectedResourceSpace, isResourceInSelection } =
  useSelectedResources()
const { loadPreview, dropPreview } = useLoadPreview(ref(FolderViewModeConstants.name.tiles))

const typeQuery = useRouteQuery('q_type')
const selectedType = computed({
  get: () => queryItemAsString(unref(typeQuery)) as RecentType | undefined,
  set: (type) => (typeQuery.value = type)
})

const breadcrumbs = computed(() => [{ text: $gettext('Recent'), onClick: load }])
const isLoading = computed(
  () =>
    loadTask.isRunning ||
    !loadTask.last ||
    (loadOlderTask.isRunning && !unref(recentResources).length)
)
const recent = shallowRef<RecentResources>()

// from the store, so that renamed and deleted ones are up to date
const allResources = computed(() =>
  resourcesStore.activeResources
    .filter(({ id }) => unref(recent)?.actions.has(id))
    .toSorted((a, b) => getTimestamp(b) - getTimestamp(a))
)
const recentResources = computed(() =>
  unref(allResources).filter((resource) => {
    const type = getType(resource)
    // a folder is only worth showing for its page or for the many items in it that got changed
    if (type === 'folder' && !getAction(resource).count) {
      return false
    }
    return unref(selectedType)
      ? type === unref(selectedType)
      : !unref(recent).bulkIds.has(resource.id)
  })
)
const tileCount = computed(() => (unref(isMobile) ? 3 : 5))
const tiles = computed(() => unref(recentResources).slice(0, unref(tileCount)))
const groups = computed(() => {
  const titles: Record<RecentPeriod, string> = {
    today: $gettext('Today'),
    yesterday: $gettext('Yesterday'),
    week: $gettext('Last 7 days'),
    older: $gettext('Older')
  }
  const rest = unref(recentResources).slice(unref(tileCount))
  return (Object.keys(titles) as RecentPeriod[])
    .map((period) => ({
      period,
      title: titles[period],
      resources: rest.filter((resource) => getRecentPeriod(getAction(resource).at) === period)
    }))
    .filter(({ resources }) => resources.length)
})

const keyActions = useKeyboardActions()
useKeyboardFileNavigation(keyActions, recentResources, ref(FolderViewModeConstants.name.table))
useKeyboardFileActions(keyActions)

function getAction({ id }: Resource) {
  return unref(recent).actions.get(id)
}

function getType(resource: Resource) {
  return getRecentType(resource, unref(recent).pageIds.has(resource.id))
}

function getTimestamp(resource: Resource) {
  return Date.parse(getAction(resource).at)
}

function getTime(at: string) {
  const date = DateTime.fromISO(at).setLocale(language.current)
  switch (getRecentPeriod(at)) {
    case 'today':
      return formatRelativeDateFromDateTime(date, language.current)
    case 'yesterday':
      return date.toLocaleString(DateTime.TIME_SIMPLE)
    case 'week':
      return date.toLocaleString({ weekday: 'long' })
    default:
      return date.toLocaleString(DateTime.DATE_MED)
  }
}

function getDescription(resource: Resource) {
  const { action, at, count } = getAction(resource)
  const time = getTime(at)
  if (action === 'opened') {
    return $gettext('Opened %{time}', { time })
  }
  if (!count) {
    return $gettext('Edited %{time}', { time })
  }
  if (resource.isFolder) {
    return $ngettext('%{count} item, %{time}', '%{count} items, %{time}', count, {
      // there can be more than the server tells
      count: count > 999 ? '999+' : count.toString(),
      time
    })
  }
  const others = count - 1
  return $ngettext('With %{others} other, %{time}', 'With %{others} others, %{time}', others, {
    others: others > 999 ? '999+' : others.toString(),
    time
  })
}

function showPreview(resource: Resource) {
  loadPreview({ space: getMatchingSpace(resource), resource })
}

function show(result: RecentResources) {
  recent.value = result
  resourcesStore.initResourceList({ currentFolder: null, resources: result.resources })
}

async function load() {
  loadOlderTask.cancelAll()
  resourcesStore.clearResourceList()
  resourcesStore.setAncestorMetaData({})
  try {
    show(await loadTask.perform())
  } catch (error) {
    // a newer load or leaving the page cancels this one
    if (error === 'cancel') {
      return
    }
    console.error(error)
    showErrorMessage({ title: $gettext('Failed to load your recent files'), errors: [error] })
    return
  }
  try {
    const result = await loadOlderTask.perform()
    if (result) {
      show(result)
    }
  } catch (error) {
    // what is there already is worth more than an error
    if (error !== 'cancel') {
      console.error(error)
    }
  }
}

onMounted(() => {
  // this is the start page for everyone, but guests have no list, the redirect knows their page
  if (!spacesStore.personalSpace) {
    router.replace(createLocationSpaces('files-spaces-generic'))
    return
  }
  load()
})
</script>
<style>
@reference '@opencloud-eu/design-system/tailwind';

/* the classes of the tiles and the table are utilities as well */
@layer utilities {
  /* small tiles with the preview next to the name */
  .files-recent-tiles .oc-tiles-controls {
    @apply hidden;
  }
  .files-recent-tiles .oc-tile-card {
    @apply rounded-xl;
  }
  .files-recent-tiles .oc-tile-card:not(.oc-tile-card-selected, :hover) {
    @apply bg-role-surface-container-high;
  }
  .files-recent-tiles .oc-tile-card:not(.oc-tile-card-selected) {
    @apply outline-none;
  }
  .files-recent-tiles .oc-card-body {
    @apply flex-row items-center gap-1 p-2;
  }
  .files-recent-tiles .oc-card-body > :first-child {
    @apply w-12 shrink-0;
  }
  .files-recent-tiles .oc-card-body > :last-child {
    @apply min-w-0 grow py-0 pe-0;
  }
  .files-recent-tiles .oc-card-media-top {
    @apply aspect-square overflow-hidden rounded-lg;
  }
  .files-recent-tiles .tile-preview {
    @apply aspect-square rounded-lg;
  }
  .files-recent-tiles .tile-default-image,
  .files-recent-tiles .tile-default-image svg {
    @apply size-8 p-0;
  }

  /* rows without lines, the rounded hover background goes a bit beyond the text */
  .files-recent-list {
    @apply px-2;
  }
  .files-recent-list tr {
    @apply h-13 border-0;
  }
  .files-recent-list td:first-child {
    @apply rounded-s-xl ps-2;
  }
  .files-recent-list td:last-child {
    @apply rounded-e-xl pe-2;
  }
}
</style>
