<template>
  <table class="w-full table-fixed border-collapse text-sm">
    <thead>
      <tr class="border-b border-role-outline-variant text-left">
        <th scope="col" class="p-2" v-text="$gettext('Name')" />
        <th scope="col" class="w-36 p-2" v-text="$gettext('Modified')" />
        <th scope="col" class="w-24 p-2 text-right" v-text="$gettext('Size')" />
      </tr>
    </thead>
    <tbody>
      <tr v-for="item in items" :key="item.id" class="border-b border-role-outline-variant">
        <td class="p-2">
          <page-link
            class="hover:underline"
            :space="space"
            :resource="item"
            :icon="meta.pages[item.fileId]?.icon"
          />
        </td>
        <td class="p-2" v-text="item.mdate ? formatRelativeDateFromRFC(item.mdate, current) : ''" />
        <td
          class="p-2 text-right"
          v-text="item.isFolder ? '' : formatFileSize(item.size, current)"
        />
      </tr>
    </tbody>
  </table>
</template>

<script setup lang="ts">
import { useGettext } from 'vue3-gettext'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { formatFileSize, formatRelativeDateFromRFC } from '@opencloud-eu/web-pkg'
import PageLink from './PageLink.vue'
import type { FolderMeta } from '../helpers/folderMeta'

defineProps<{ space: SpaceResource; items: Resource[]; meta: Readonly<FolderMeta> }>()

const { $gettext, current } = useGettext()
</script>
