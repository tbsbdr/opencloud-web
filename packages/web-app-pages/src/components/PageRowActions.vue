<!-- for the mouse. by keyboard: "Add subpage" in the menu of a page, then Alt and the arrow keys -->
<template>
  <span
    v-if="place"
    class="pages-insert pointer-events-none absolute inset-x-0 -bottom-[11px] z-10 flex h-5 items-center"
    aria-hidden="true"
  >
    <oc-button
      v-oc-tooltip="$gettext('Insert page here')"
      appearance="raw"
      no-hover
      tabindex="-1"
      class="pointer-events-auto size-5 shrink-0 rounded-full bg-role-primary text-role-on-primary"
      @mousedown.prevent
      @click="insert"
    >
      <oc-icon name="add" fill-type="line" size-class="size-4" color="currentColor" />
    </oc-button>
    <span class="h-0.5 grow bg-role-primary" />
  </span>
  <oc-button
    v-if="canHaveSubpages(node)"
    v-oc-tooltip="$gettext('Add subpage to %{name}', { name: node.resource.name })"
    appearance="raw"
    no-hover
    tabindex="-1"
    aria-hidden="true"
    class="pages-add-subpage size-6 shrink-0 rounded-md not-in-[.oc-tree-item-row:hover]:hidden"
    @mousedown.prevent
    @click="addSubpage(node.space, node.resource)"
  >
    <oc-icon name="add" fill-type="line" size-class="size-4" />
  </oc-button>
</template>

<script setup lang="ts">
import { unref } from 'vue'
import type { NavTreeNode } from '@opencloud-eu/web-pkg'
import type { usePageInsert } from '../composables/usePageInsert'
import { useSubpages } from '../composables/useSubpages'

const { node, pageInsert } = defineProps<{
  node: NavTreeNode
  /** shared by all rows of the tree */
  pageInsert: ReturnType<typeof usePageInsert>
}>()

const { canHaveSubpages, addSubpage, insertPage } = useSubpages()
const place = pageInsert.useShownPlace(() => node)

function insert() {
  const { target, position, siblings } = unref(place)
  pageInsert.hide()
  return insertPage(
    node.space,
    target,
    position,
    siblings.map(({ fileId }) => fileId)
  )
}
</script>
