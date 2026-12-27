<!-- the way to move a card without dragging it -->
<template>
  <oc-button
    :id="toggleId"
    v-oc-tooltip="$gettext('Move')"
    appearance="raw"
    size="small"
    class="pages-move-card shrink-0 p-1"
    :aria-label="$gettext('Move %{name}', { name: file.name })"
  >
    <oc-icon name="more-2" size="small" />
  </oc-button>
  <oc-drop
    :toggle="`#${toggleId}`"
    :title="$gettext('Move to')"
    padding-size="small"
    close-on-click
  >
    <ul class="m-0 list-none p-0" :aria-label="$gettext('Move to')">
      <li v-for="target in targets" :key="target.folder.id">
        <oc-button
          appearance="raw"
          class="pages-move-target w-full p-2"
          justify-content="left"
          @click="emit('move', target.folder)"
        >
          <oc-icon name="folder" fill-type="line" size="small" />
          <span class="truncate" v-text="target.title" />
        </oc-button>
      </li>
    </ul>
  </oc-drop>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import type { Resource } from '@opencloud-eu/web-client'

defineProps<{ file: Resource; targets: { folder: Resource; title: string }[] }>()
const emit = defineEmits<{ (e: 'move', folder: Resource): void }>()

const toggleId = useId()
</script>
