<template>
  <ul
    class="ext:m-0 ext:grid ext:list-none ext:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] ext:gap-4 ext:p-0"
  >
    <li v-for="item in items" :key="item.fileId">
      <component
        :is="opens(item) ? 'router-link' : 'div'"
        :to="opens(item) ? linkTo(item) : undefined"
        class="ext:block ext:overflow-hidden ext:rounded-xl ext:border ext:border-role-outline-variant ext:text-role-on-surface ext:no-underline"
        :class="{ 'ext:hover:bg-role-surface-container-high': opens(item) }"
      >
        <div
          class="ext:flex ext:h-32 ext:items-center ext:justify-center ext:bg-role-surface-container ext:bg-cover ext:bg-center ext:text-5xl"
          :style="tileStyle(item)"
          aria-hidden="true"
        >
          <template v-if="!tileStyle(item)">
            <template v-if="meta.pages[item.fileId]?.icon">{{
              meta.pages[item.fileId].icon
            }}</template>
            <resource-icon v-else :resource="item" size="xlarge" />
          </template>
        </div>
        <div class="ext:truncate ext:p-3 ext:text-sm ext:font-semibold">
          {{ opens(item) ? pageTitle(item.name) : item.name }}
        </div>
      </component>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, unref, watch } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { ResourceIcon, usePreviewService } from '@opencloud-eu/web-pkg'
import { type FolderMeta, pageRoute, pageTitle } from '../composables/pageTree'
import { isPage, usePagesFs } from '../composables/usePagesFs'

// "Folder as gallery": a tile per item with the page cover or the file's preview image
const props = defineProps<{ space: SpaceResource; items: Resource[]; meta: FolderMeta }>()
const fs = usePagesFs()
const previewService = usePreviewService()
const images = ref<Record<string, string>>({})
// cover images are our own object URLs; previews belong to the preview service's cache
let ownUrls: string[] = []

function opens(item: Resource) {
  return item.isFolder || isPage(item)
}
function linkTo(item: Resource) {
  return pageRoute(props.space.driveAlias, item.path)
}
function tileStyle(item: Resource) {
  const cover = props.meta.pages[item.fileId]?.cover
  if (cover?.startsWith('color:')) {
    return { background: cover.slice(6) }
  }
  const src = unref(images)[item.fileId]
  return src ? { backgroundImage: `url(${src})` } : undefined
}

async function imageFor(item: Resource) {
  const cover = props.meta.pages[item.fileId]?.cover
  if (cover?.startsWith('file:')) {
    const url = await fs.coverUrl(props.space, cover.slice(5))
    ownUrls.push(url)
    return url
  }
  if (opens(item)) {
    return ''
  }
  return previewService.loadPreview({
    space: props.space,
    resource: item,
    dimensions: [400, 400],
    processor: 'fit'
  })
}
function release() {
  ownUrls.forEach((u) => URL.revokeObjectURL(u))
  ownUrls = []
}

watch(
  () => [props.items, props.meta] as const,
  async (_, __, onCleanup) => {
    let stale = false
    onCleanup(() => (stale = true))
    release()
    const loaded: Record<string, string> = {}
    // a missing preview only means the tile shows the icon
    await Promise.all(
      props.items.map(async (item) => {
        loaded[item.fileId] = (await imageFor(item).catch(() => '')) || ''
      })
    )
    if (!stale) {
      images.value = loaded
    }
  },
  { immediate: true }
)
onBeforeUnmount(release)
</script>
