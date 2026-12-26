<template>
  <!-- rendered by the runtime in its sidebar (extension point app.pages.sidebar-nav.main) -->
  <nav
    v-if="space"
    class="ext:flex ext:flex-col ext:gap-2 ext:px-3 ext:pt-3"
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
      class="pages-home ext:flex ext:items-center ext:gap-2 ext:rounded-lg ext:py-1.5 ext:ps-8 ext:pe-2 ext:no-underline ext:text-role-on-surface"
      :class="{ 'ext:bg-role-secondary-container ext:font-semibold': isHome }"
      :to="pageRoute(space.driveAlias, '/')"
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
import { INDEX_FILE, pageRoute } from '../composables/pageTree'
import { usePagesContext } from '../composables/usePagesContext'
import PageTreeNode from './PageTreeNode.vue'

const ctx = usePagesContext()
const { space, spaces, path } = ctx
const isHome = computed(() => unref(path) === '/' || unref(path) === `/${INDEX_FILE}`)
</script>
