<template>
  <section v-if="links.length" :aria-labelledby="headingId">
    <div class="border-t border-role-outline-variant pt-4">
      <h2
        :id="headingId"
        class="m-0 mb-2 text-sm font-semibold text-role-on-surface-variant"
        v-text="$gettext('Linked from')"
      />
      <ul class="m-0 flex list-none flex-wrap gap-2 p-0">
        <li v-for="{ space, resource } in links" :key="resource.id" class="max-w-full">
          <page-link
            :space="space"
            :resource="resource"
            class="rounded-lg border border-role-outline-variant px-3 py-1.5 hover:bg-role-surface-container"
          />
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import PageLink from './PageLink.vue'
import { useBacklinks } from '../composables/useBacklinks'

const { targetIds } = defineProps<{
  /** the file id of the page, and the one of its folder if it is the page of a folder */
  targetIds: string[]
}>()

const headingId = useId()
const { links } = useBacklinks({ targetIds: () => targetIds })
</script>
