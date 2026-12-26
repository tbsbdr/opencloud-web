<template>
  <section class="pages-children" :aria-label="$gettext('In this folder')">
    <div class="ext:flex ext:items-center ext:justify-between">
      <h2 class="pages-children-title" v-text="$gettext('In this folder')" />
      <div class="ext:flex ext:gap-1" role="group" :aria-label="$gettext('View')">
        <oc-button
          v-for="v in views"
          :key="v.id"
          v-oc-tooltip="v.label"
          appearance="raw"
          size="small"
          :aria-label="v.label"
          :aria-pressed="view === v.id"
          :class="{ 'ext:bg-role-secondary-container': view === v.id }"
          @click="setView(v.id)"
        >
          <oc-icon :name="v.icon" fill-type="line" size="small" />
        </oc-button>
      </div>
    </div>
    <table
      v-if="view === 'table'"
      class="pages-children-table ext:w-full ext:border-collapse ext:text-sm"
    >
      <thead>
        <tr>
          <th scope="col" v-text="$gettext('Name')" />
          <th scope="col" v-text="$gettext('Modified')" />
          <th scope="col" v-text="$gettext('Size')" />
        </tr>
      </thead>
      <tbody>
        <tr v-for="item in items" :key="item.fileId">
          <td>
            <router-link
              v-if="item.isFolder || isPage(item)"
              :to="linkTo(item)"
              class="ext:flex ext:items-center ext:gap-2"
            >
              <resource-icon :resource="item" size="small" />{{ pageTitle(item.name) }}
            </router-link>
            <span v-else class="ext:flex ext:items-center ext:gap-2"
              ><resource-icon :resource="item" size="small" />{{ item.name }}</span
            >
          </td>
          <td>
            {{ item.mdate ? formatRelativeDateFromJSDate(new Date(item.mdate), current) : '' }}
          </td>
          <td>{{ item.isFolder ? '' : formatFileSize(item.size, current) }}</td>
        </tr>
      </tbody>
    </table>
    <folder-gallery v-else-if="view === 'gallery'" :space="space" :items="items" :meta="meta" />
    <folder-board
      v-else-if="view === 'board' && folderResource"
      :space="space"
      :folder="folderResource"
      :items="items"
      :meta="meta"
    />
    <ul v-else>
      <li v-for="item in items" :key="item.fileId">
        <router-link v-if="item.isFolder || isPage(item)" :to="linkTo(item)">
          <span class="pages-children-icon" aria-hidden="true">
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
          {{ pageTitle(item.name) }}
        </router-link>
        <span v-else class="pages-children-file">
          <resource-icon :resource="item" size="small" class="pages-children-icon" />{{ item.name }}
        </span>
      </li>
    </ul>
    <oc-button appearance="raw" class="pages-children-add" @click="addPage">
      <oc-icon name="add" size="small" /> {{ $gettext('New subpage') }}
    </oc-button>
  </section>
</template>

<script setup lang="ts">
import { ref, unref, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { FolderMeta, emptyMeta, pageRoute, pageTitle } from '../composables/pageTree'
import {
  ResourceIcon,
  formatFileSize,
  formatRelativeDateFromJSDate,
  useMessages,
  useRouter
} from '@opencloud-eu/web-pkg'
import { isPage, treeVersion, usePagesFs } from '../composables/usePagesFs'
import FolderGallery from './FolderGallery.vue'
import FolderBoard from './FolderBoard.vue'

const props = defineProps<{ space: SpaceResource; folder: string }>()
const { $gettext, current } = useGettext()

// "Folder as data view": the same items as cards, a table with file details, a gallery or a board
const views = [
  { id: 'cards', icon: 'layout-grid', label: $gettext('Cards') },
  { id: 'table', icon: 'table', label: $gettext('Table') },
  { id: 'gallery', icon: 'gallery', label: $gettext('Gallery') },
  { id: 'board', icon: 'layout-column', label: $gettext('Board') }
]
const view = ref(localStorage.getItem('pages.folderView') || 'cards')
function setView(v: string) {
  view.value = v
  localStorage.setItem('pages.folderView', v)
}
function linkTo(item: Resource) {
  return pageRoute(props.space.driveAlias, item.path)
}
const router = useRouter()
const { listFolder, createPage } = usePagesFs()
const items = ref<Resource[]>([])
const meta = ref<FolderMeta>(emptyMeta())
const folderResource = ref<Resource | null>(null)

watch(
  () => unref(treeVersion),
  async () => {
    const r = await listFolder(props.space, props.folder)
    items.value = r.items
    meta.value = r.meta
    folderResource.value = r.folder
  },
  { immediate: true }
)

const { showErrorMessage } = useMessages()
async function addPage() {
  const last = unref(items).at(-1)
  try {
    const page = await createPage(
      props.space,
      props.folder,
      $gettext('Untitled'),
      last?.fileId || null
    )
    await router.push(pageRoute(props.space.driveAlias, page.path))
  } catch (e) {
    showErrorMessage({ title: $gettext('Page could not be created'), errors: [e as Error] })
  }
}
</script>

<style scoped>
.pages-children {
  margin-top: 40px;
  border-top: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  padding-top: 16px;
}
.pages-children-title {
  font-size: 0.875rem;
  font-weight: 600;
  margin: 0 0 8px;
  opacity: 0.8;
}
.pages-children ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 8px;
}
.pages-children ul a,
.pages-children-file {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  border-radius: 12px;
  color: inherit;
  text-decoration: none;
}
.pages-children ul a:hover {
  background: var(--oc-role-surface-container-high, #eef1f2);
}
.pages-children-file {
  opacity: 0.75;
}
.pages-children-icon {
  width: 18px;
  display: inline-flex;
  justify-content: center;
}
.pages-children-table th {
  text-align: start;
  font-weight: 600;
  font-size: 0.75rem;
  padding: 8px;
  border-bottom: 1px solid var(--oc-role-outline-variant, #dbe4e8);
}
.pages-children-table td {
  padding: 8px;
  border-bottom: 1px solid var(--oc-role-surface-container-high, #eef1f2);
}
.pages-children-table a {
  color: inherit;
  text-decoration: none;
}
.pages-children-table a:hover {
  text-decoration: underline;
}
.pages-children-add {
  margin-top: 12px;
  display: inline-flex;
  gap: 8px;
  align-items: center;
}
</style>
