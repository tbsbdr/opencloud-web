<template>
  <!-- rendered by the runtime in its sidebar (extension point app.pages.sidebar-nav.main) -->
  <nav
    v-if="space"
    class="flex flex-col gap-2 px-3 pt-3"
    :aria-label="$gettext('Pages navigation')"
  >
    <oc-select
      :model-value="space"
      :options="spaces"
      option-label="name"
      :label="$gettext('Space')"
      label-hidden
      :clearable="false"
      :searchable="false"
      @update:model-value="(s: SpaceResource) => ctx.go(s, '/')"
    />
    <router-link
      class="pages-home flex items-center gap-2 rounded-lg py-1.5 ps-8 pe-2 no-underline text-role-on-surface"
      :class="{ 'bg-role-secondary-container font-semibold': isHome }"
      :to="{ name: 'pages', params: { driveAliasAndItem: space.driveAlias } }"
    >
      <oc-icon name="home-4" fill-type="line" size="small" /> {{ $gettext('Start') }}
    </router-link>
    <page-tree-node
      :key="space.id"
      :space="space"
      :drive-alias="space.driveAlias"
      folder="/"
      :current-path="path"
      @add-subpage="ctx.addSubpage"
      @move="
        ({ node, target, position }) =>
          ctx.guard(() => ctx.fs.moveNode(space!, node, target, position))
      "
      @move-by="({ node, delta }) => ctx.guard(() => ctx.fs.moveBy(space!, node, delta))"
    />
  </nav>
</template>

<script setup lang="ts">
import { computed, unref } from 'vue'
import type { SpaceResource } from '@opencloud-eu/web-client'
import { INDEX_FILE } from '../composables/pageTree'
import { usePagesContext } from '../composables/usePagesContext'
import PageTreeNode from './PageTreeNode.vue'

const ctx = usePagesContext()
const { space, spaces, path } = ctx
const isHome = computed(() => unref(path) === '/' || unref(path) === `/${INDEX_FILE}`)
</script>
