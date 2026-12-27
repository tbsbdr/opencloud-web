<!-- a new page for everybody who opens its short URL, to write something down right away -->
<template>
  <div class="flex size-full items-center justify-center">
    <no-content-message v-if="hasFailed" icon="error-warning">
      <template #message>
        <span v-text="$gettext('Page could not be created')" />
      </template>
      <template #callToAction>
        <oc-button appearance="outline" @click="open">
          <span v-text="$gettext('Try again')" />
        </oc-button>
      </template>
    </no-content-message>
    <app-loading-spinner v-else />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useGettext } from 'vue3-gettext'
import {
  AppLoadingSpinner,
  NoContentMessage,
  useRouter,
  useSpacesStore
} from '@opencloud-eu/web-pkg'
import { useNewPage } from '../composables/useNewPage'
import { createPageLocation } from '../helpers/pages'

const { $gettext } = useGettext()
const router = useRouter()
const spacesStore = useSpacesStore()
const { getNewPage } = useNewPage()
const hasFailed = ref(false)

async function open() {
  hasFailed.value = false
  try {
    const { personalSpace } = spacesStore
    if (!personalSpace) {
      throw new Error('There is no personal space to create a page in')
    }
    // instead of this route, going back or reloading must not create another page
    await router.replace(createPageLocation(personalSpace, await getNewPage(personalSpace)))
  } catch (error) {
    console.error(error)
    hasFailed.value = true
  }
}
onMounted(open)
</script>
