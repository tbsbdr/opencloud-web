<!-- moves the page with one click on a folder -->
<template>
  <oc-button :id="toggleId" appearance="raw" size="small" class="pages-choose-place">
    <oc-icon name="folder-transfer" fill-type="line" size="small" />
    <span v-text="$gettext('Move')" />
  </oc-button>
  <oc-drop
    ref="drop"
    :toggle="`#${toggleId}`"
    :title="$gettext('Move')"
    :is-menu="false"
    popup-type="dialog"
    padding-size="small"
    @show-drop="load"
    @hide-drop="request++"
  >
    <div class="flex w-80 max-w-full flex-col gap-2 text-sm">
      <oc-text-input v-model="term" :label="$gettext('Search folder')" />
      <oc-spinner v-if="!places" class="mx-auto" :aria-label="$gettext('Loading folders')" />
      <template v-else>
        <ul class="oc-list m-0 max-h-60 overflow-y-auto">
          <li v-for="place in foundPlaces" :key="`${place.space.id}:${place.folder.path}`">
            <oc-button
              class="pages-place w-full px-2 py-1.5"
              appearance="raw"
              justify-content="left"
              :disabled="isMoving"
              @click="move(place)"
            >
              <!-- the name first, long paths get cut -->
              <span class="flex min-w-0 flex-col items-start" :title="getPlaceLabel(place)">
                <span class="max-w-full truncate" v-text="getPlaceName(place)" />
                <span
                  v-if="place.folder.path !== '/'"
                  class="max-w-full truncate text-xs text-role-on-surface-variant"
                  v-text="getPlaceParentLabel(place)"
                />
              </span>
              <oc-icon
                v-if="place.isShared"
                class="ms-auto"
                name="group"
                fill-type="line"
                size="small"
                :accessible-label="$gettext('Others can see it')"
              />
            </oc-button>
          </li>
        </ul>
        <p
          v-if="!foundPlaces.length"
          class="m-0 px-2"
          role="status"
          v-text="$gettext('No folder found')"
        />
        <p
          v-if="!isComplete"
          class="pages-places-incomplete m-0 px-2 text-xs"
          v-text="$gettext('There are more folders than this list shows.')"
        />
      </template>
      <p class="m-0 px-2 text-xs text-role-on-surface-variant" v-text="hint" />
    </div>
  </oc-drop>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, unref, useId, useTemplateRef } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useMessages } from '@opencloud-eu/web-pkg'
import type { OcDrop } from '@opencloud-eu/design-system/components'
import { useMovePage } from '../composables/useMovePage'
import { getFolderPath } from '../composables/usePageFiles'
import { usePlaces } from '../composables/usePlaces'
import { getPlaceLabel, getPlaceName, getPlaceParentLabel, type Place } from '../helpers/places'

const { space, page } = defineProps<{
  space: SpaceResource
  page: Resource
}>()

const { $gettext } = useGettext()
const { showErrorMessage } = useMessages()
const { listPlaces } = usePlaces()
const { movePageTo } = useMovePage()

const toggleId = useId()
const drop = useTemplateRef<InstanceType<typeof OcDrop>>('drop')
const term = ref('')
// null until they are loaded
const places = shallowRef<Place[] | null>(null)
const isComplete = ref(true)
const isMoving = ref(false)

const foundPlaces = computed(() => {
  const search = unref(term).trim().toLowerCase()
  return (unref(places) ?? []).filter((place) =>
    getPlaceLabel(place).toLowerCase().includes(search)
  )
})
const hint = $gettext(
  'Others can see the page in a shared folder and in the space of a team. Links to it have to be set again, and files it shows stay here.'
)

function isCurrentPlace({ space: { id }, folder }: Place) {
  return id === space.id && folder.path === getFolderPath(page)
}

// a drop that got closed or opened again doesn't wait for the answers of before
let request = 0
async function load() {
  const ownRequest = ++request
  term.value = ''
  places.value = null
  try {
    const result = await listPlaces(space)
    if (ownRequest === request) {
      places.value = result.places.filter((place) => !isCurrentPlace(place))
      isComplete.value = result.isComplete
    }
  } catch (error) {
    console.error(error)
    if (ownRequest === request) {
      places.value = []
      showErrorMessage({ title: $gettext('Folders could not be loaded'), errors: [error] })
    }
  }
}

async function move(place: Place) {
  isMoving.value = true
  try {
    if (await movePageTo(space, page, place)) {
      unref(drop)?.hide()
    }
  } catch (error) {
    console.error(error)
    showErrorMessage({ title: $gettext('Page could not be moved'), errors: [error] })
  } finally {
    isMoving.value = false
  }
}
</script>
