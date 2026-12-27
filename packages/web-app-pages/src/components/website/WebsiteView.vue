<!-- published pages for everybody who has the link, without anything of the app around them -->
<template>
  <div class="flex w-full flex-col self-stretch bg-role-surface text-role-on-surface">
    <header class="flex min-h-15 items-center bg-role-chrome px-4 sm:px-8">
      <strong class="text-xl text-role-on-chrome" v-text="websiteName" />
    </header>
    <main
      v-if="state === 'locked'"
      id="web-content-main"
      class="mx-auto w-full max-w-105 flex-1 px-4 py-16"
    >
      <website-password :is-wrong="isPasswordWrong" @submit="unlock" />
    </main>
    <div
      v-else
      class="mx-auto flex w-full max-w-300 flex-1 flex-col gap-4 p-4 sm:flex-row sm:gap-10 sm:p-8"
    >
      <nav
        v-if="hasNavigation && query[websiteQuery.navigation] !== '0'"
        class="shrink-0 sm:w-58"
        :aria-label="$gettext('Pages')"
      >
        <website-link path="/" :is-active="path === '/'">{{ $gettext('Overview') }}</website-link>
        <website-nav
          folder="/"
          :current-path="path"
          :load-folder="loadFolder"
          :load-icon="loadIcon"
        />
      </nav>
      <main id="web-content-main" class="min-w-0 flex-1" :aria-busy="state === 'loading'">
        <p v-if="state === 'failed'" role="alert" v-text="$gettext('Page could not be loaded')" />
        <article v-else-if="page" class="pages-prose">
          <div class="pages-column mb-6">
            <h1 class="pages-prose-title m-0" v-text="pageName" />
            <p
              v-if="modified"
              class="m-0 mt-2 text-sm text-role-on-surface-variant"
              v-text="$gettext('Updated %{date}', { date: modified })"
            />
          </div>
          <text-editor-viewer
            :key="page.path"
            :content="page.content"
            :content-type="page.contentType"
            :aria-label="pageName"
          />
        </article>
        <app-loading-spinner v-else />
      </main>
    </div>
    <footer
      class="p-4 text-center text-xs text-role-on-surface-variant"
      v-text="$gettext('Made with OpenCloud')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import {
  AppLoadingSpinner,
  formatDateFromHTTP,
  TextEditorViewer,
  useDocumentTitle,
  useRoute
} from '@opencloud-eu/web-pkg'
import WebsiteLink from './WebsiteLink.vue'
import WebsiteNav from './WebsiteNav.vue'
import WebsitePassword from './WebsitePassword.vue'
import { useWebsite } from '../../composables/useWebsite'
import { normalizePath } from '../../helpers/path'
import { websiteQuery } from '../../helpers/website'
import '../../styles/prose.css'

const { $gettext, current: language } = useGettext()
const route = useRoute()
const query = computed(() => unref(route).query)
const path = computed(() => normalizePath([unref(route).params.item ?? ''].flat().join('/')))

const { state, isPasswordWrong, hasNavigation, page, loadFolder, loadIcon, unlock } = useWebsite({
  token: String(unref(route).params.token),
  path: () => unref(path)
})

const websiteName = computed(
  () => String(unref(query)[websiteQuery.title] ?? '') || $gettext('Website')
)
// the root of a link has no name
const pageName = computed(() => unref(page)?.name || unref(websiteName))
const modified = computed(() => {
  const date = unref(page)?.modified
  return date && unref(query)[websiteQuery.updated] !== '0'
    ? formatDateFromHTTP(date, language)
    : ''
})
useDocumentTitle({ titleSegments: computed(() => [unref(pageName)]) })
</script>
