<template>
  <node-view-wrapper class="text-editor-file-card" contenteditable="false">
    <div class="flex items-center gap-3 px-4 py-3">
      <resource-icon :resource="file" size-class="size-8" class="shrink-0" />
      <component
        :is="href ? 'a' : 'span'"
        class="text-editor-file-card-name min-w-0 flex-1 truncate font-semibold"
        v-bind="href ? { href, target: '_blank', rel: 'noopener' } : {}"
      >
        {{ file.name }}
      </component>
    </div>
  </node-view-wrapper>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { nodeViewProps, NodeViewWrapper } from '@tiptap/vue-3'
import type { Resource } from '@opencloud-eu/web-client'
import ResourceIcon from '../../components/FilesList/ResourceIcon.vue'
import { getWebUrl } from '../extensions/linkCard'

const props = defineProps(nodeViewProps)

const href = computed(() => getWebUrl(props.node.attrs.href))
// as much as the note knows, so a card doesn't cost a request
const file = computed(() => {
  const name = String(props.node.attrs.name)
  return {
    type: 'file',
    name,
    extension: name.split('.').pop(),
    mimeType: props.node.attrs.mimeType
  } as Resource
})
</script>

<style scoped>
.text-editor-file-card {
  margin: 8px 0;
  overflow: hidden;
  border: 1px solid var(--oc-role-outline-variant);
  border-radius: 12px;
}
.text-editor-file-card.ProseMirror-selectednode {
  outline: 2px solid var(--oc-role-outline);
}
.text-editor-file-card-name {
  color: inherit;
  text-decoration: none;
}
a.text-editor-file-card-name:hover {
  text-decoration: underline;
}
</style>
