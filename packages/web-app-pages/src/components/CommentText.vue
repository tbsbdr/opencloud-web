<!-- the text of a comment. An editor for each of them would be a lot for a few words. -->
<template>
  <template v-for="(node, index) in nodes" :key="index">
    <component :is="getTextTag(node)" v-if="node.type === 'text'">{{ node.text }}</component>
    <br v-else-if="node.type === 'hardBreak'" />
    <component :is="blocks[node.type]?.tag ?? 'div'" v-else :class="blocks[node.type]?.class">
      <comment-text :nodes="node.content ?? []" />
    </component>
  </template>
</template>

<script setup lang="ts">
import type { useNoteConverter } from '@opencloud-eu/web-pkg/editor'

type NoteNode = ReturnType<ReturnType<typeof useNoteConverter>['markdownToNote']>

defineProps<{ nodes: NoteNode[] }>()

const blocks: Record<string, { tag: string; class?: string }> = {
  paragraph: { tag: 'p', class: 'm-0 mt-1 whitespace-pre-wrap wrap-anywhere' },
  bulletList: { tag: 'ul', class: 'm-0 mt-1 list-disc ps-5' },
  orderedList: { tag: 'ol', class: 'm-0 mt-1 list-decimal ps-5' },
  listItem: { tag: 'li' }
}

function getTextTag({ marks }: NoteNode) {
  return marks?.some(({ type }) => type === 'bold') ? 'strong' : 'span'
}
</script>
