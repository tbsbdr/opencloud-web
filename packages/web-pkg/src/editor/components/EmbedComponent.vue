<template>
  <node-view-wrapper class="text-editor-embed" contenteditable="false">
    <iframe
      v-if="embed && isLoaded"
      ref="frame"
      :src="embed.src"
      :title="title"
      sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
      allow="fullscreen; picture-in-picture"
      referrerpolicy="strict-origin-when-cross-origin"
    />
    <!-- nobody gets in touch with another website just by opening a note -->
    <div v-else-if="embed" class="text-editor-embed-consent">
      <oc-button appearance="filled" @click="load">
        <oc-icon name="play" size="small" />
        <span v-text="$gettext('Load from %{provider}', { provider: embed.provider })" />
      </oc-button>
      <p
        v-text="
          $gettext('%{provider} will get to know your IP address.', { provider: embed.provider })
        "
      />
    </div>
    <a v-if="url" :href="url" target="_blank" rel="noopener noreferrer" v-text="title" />
  </node-view-wrapper>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, unref, useTemplateRef } from 'vue'
import { nodeViewProps, NodeViewWrapper } from '@tiptap/vue-3'
import { useGettext } from 'vue3-gettext'
import { getWebUrl } from '../extensions/linkCard'
import { getEmbed } from '../helpers/embed'

const props = defineProps(nodeViewProps)
const { $gettext } = useGettext()

const url = computed(() => getWebUrl(props.node.attrs.url))
const title = computed<string>(() => props.node.attrs.title || unref(url))
const embed = computed(() => getEmbed(unref(url)))
const isLoaded = ref(false)

const frame = useTemplateRef<HTMLIFrameElement>('frame')
async function load() {
  isLoaded.value = true
  await nextTick()
  // the button is gone, the focus would start over at the top of the page
  unref(frame)?.focus()
}
</script>

<style scoped>
.text-editor-embed {
  margin: 8px 0;
}
.text-editor-embed iframe,
.text-editor-embed-consent {
  width: 100%;
  aspect-ratio: 16 / 9;
  border: 0;
  border-radius: 12px;
}
.text-editor-embed-consent {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: var(--oc-role-surface-container);
}
.text-editor-embed-consent p {
  margin: 0;
  font-size: 0.875em;
  color: var(--oc-role-on-surface-variant);
}
.text-editor-embed > a {
  display: block;
  margin-top: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.875em;
}
</style>
