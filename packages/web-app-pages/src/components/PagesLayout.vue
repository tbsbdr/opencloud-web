<template>
  <div class="pages-layout">
    <section class="pages-main">
      <component :is="editorRoute" v-if="space && isPageFile" :key="route.path" />
      <div v-else-if="space && folderMissingPage" class="pages-folder">
        <h1>{{ folderTitle }}</h1>
        <p v-text="$gettext('This folder has no page yet.')" />
        <oc-button appearance="filled" @click="guard(createFolderPage)">
          {{ $gettext('Create page for this folder') }}
        </oc-button>
        <folder-children :space="space" :folder="path" />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, unref, watch } from 'vue'
import { AppWrapperRoute, useClientService, useRoute, useSpacesStore } from '@opencloud-eu/web-pkg'
import { INDEX_FILE, join } from '../composables/pageTree'
import { pageHooks } from '../composables/usePagesFs'
import { usePagesContext } from '../composables/usePagesContext'
import { makePagesYjsAdapter } from '../composables/yjs'
import PageEditor from './PageEditor.vue'
import FolderChildren from './FolderChildren.vue'

const route = useRoute()
const clientService = useClientService()
const spacesStore = useSpacesStore()
const { space, spaces, path, isPageFile, go, guard, fs } = usePagesContext()

// Runs as the Notes app (text-editor): it is registered for .ocnote, and a page and a note
// share one Yjs room, so both apps edit the same file together.
const editorRoute = AppWrapperRoute(PageEditor, {
  applicationId: 'text-editor',
  yjs: { makeAdapter: makePagesYjsAdapter }
})

const folderMissingPage = ref(false)
const folderTitle = computed(() =>
  unref(path) === '/' ? unref(space)?.name : unref(path).split('/').filter(Boolean).pop()
)

// A folder opens its `_index.ocnote`, an empty route opens the personal space.
watch(
  [() => unref(route).params.driveAliasAndItem, spaces],
  async (_new, _old, onCleanup) => {
    // a slow answer for a route the user already left must not navigate back
    let stale = false
    onCleanup(() => (stale = true))
    folderMissingPage.value = false
    if (!unref(space)) {
      const first = spacesStore.personalSpace || unref(spaces)[0]
      if (first && !unref(route).params.driveAliasAndItem) {
        await go(first, '/', true)
      }
      return
    }
    if (unref(isPageFile)) {
      return
    }
    const index = join(unref(path), INDEX_FILE)
    const exists = await clientService.webdav.getFileInfo(unref(space)!, { path: index }).then(
      () => true,
      () => false
    )
    if (stale) {
      return
    }
    if (exists) {
      await go(unref(space)!, index, true)
    } else {
      folderMissingPage.value = true
    }
  },
  { immediate: true }
)

function relocate(from: string, to: string) {
  const current = unref(path)
  if (unref(space) && (current === from || current.startsWith(`${from}/`))) {
    go(unref(space)!, to + current.slice(from.length), true)
  }
}
pageHooks.relocate = relocate
onBeforeUnmount(() => {
  if (pageHooks.relocate === relocate) {
    pageHooks.relocate = () => {}
  }
})

async function createFolderPage() {
  const page = await fs.createFolderPage(unref(space)!, unref(path))
  await go(unref(space)!, page.path, true)
}
</script>

<style>
/* Pages brings its own page header; the file name bar of the app wrapper is redundant here */
body:has(.pages-layout) .oc-app-top-bar {
  display: none;
}
</style>

<style scoped>
.pages-layout {
  height: 100%;
  min-height: 0;
}
.pages-main {
  height: 100%;
  background: var(--oc-role-surface, #fff);
  overflow: hidden;
}
/* same column and rhythm as a page (PageEditor .pages-article) */
.pages-folder {
  /* the editor column is 720px including 16px padding on each side */
  max-width: 688px;
  margin: 0 auto;
  padding: 64px 48px 128px;
  box-sizing: content-box;
}
.pages-folder h1 {
  font-size: 2.25rem;
  line-height: 1.2;
  letter-spacing: -0.01em;
  margin: 0 0 16px;
}
.pages-folder p {
  margin: 0 0 16px;
}
</style>
