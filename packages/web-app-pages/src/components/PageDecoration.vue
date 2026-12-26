<template>
  <div class="pages-deco" @keydown.esc.stop="panel = null">
    <button class="pages-deco-btn" :aria-expanded="panel === 'icon'" @click="toggle('icon')">
      <oc-icon name="emotion-happy" fill-type="line" size="small" />
      {{ meta.icon ? $gettext('Change icon') : $gettext('Add icon') }}
    </button>
    <button class="pages-deco-btn" :aria-expanded="panel === 'cover'" @click="toggle('cover')">
      <oc-icon name="image" fill-type="line" size="small" />
      {{ hasCover ? $gettext('Change cover') : $gettext('Add cover') }}
    </button>
    <div
      v-if="panel === 'icon'"
      class="pages-deco-panel"
      role="group"
      :aria-label="$gettext('Icon')"
    >
      <button
        v-for="e in emojis"
        :key="e"
        class="pages-emoji"
        :aria-label="e"
        @click="pick({ icon: e })"
      >
        {{ e }}
      </button>
      <button
        v-if="meta.icon"
        class="pages-deco-btn"
        @click="pick({ icon: '' })"
        v-text="$gettext('Remove')"
      />
    </div>
    <div
      v-if="panel === 'cover'"
      class="pages-deco-panel"
      role="group"
      :aria-label="$gettext('Cover')"
    >
      <button
        v-for="c in colors"
        :key="c"
        class="pages-swatch"
        :style="{ background: c }"
        :aria-label="$gettext('Color %{color}', { color: c })"
        @click="pick({ cover: `color:${c}` })"
      />
      <label class="pages-deco-btn">
        <oc-icon name="upload" size="small" />
        {{ $gettext('Upload image') }}
        <input type="file" accept="image/*" class="ext:sr-only" @change="onFile" />
      </label>
      <button
        v-if="hasCover"
        class="pages-deco-btn"
        @click="pick({ cover: '' })"
        v-text="$gettext('Remove')"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, unref } from 'vue'
import type { PageMeta } from '../composables/pageTree'

defineProps<{ meta: PageMeta; hasCover: boolean }>()
const emit = defineEmits<{
  (e: 'change', patch: PageMeta): void
  (e: 'upload-cover', file: File): void
}>()

const panel = ref<'icon' | 'cover' | null>(null)
const emojis = [
  '📄',
  '📘',
  '📌',
  '✅',
  '💡',
  '🚀',
  '🗂️',
  '🧭',
  '⚙️',
  '🔒',
  '🌍',
  '🏠',
  '👋',
  '📅',
  '📊',
  '⚡',
  '🌱',
  '🛠️',
  '❓',
  '⭐'
]
// OpenCloud palette
const colors = ['#cfe6f1', '#e0e0ff', '#f4e9ff', '#dbe4e8', '#20434f', '#e2baff']

function toggle(p: 'icon' | 'cover') {
  panel.value = unref(panel) === p ? null : p
}
function pick(patch: PageMeta) {
  emit('change', patch)
  panel.value = null
}
function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (file) {
    emit('upload-cover', file)
  }
  panel.value = null
}
</script>

<style scoped>
.pages-deco {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin-bottom: 8px;
  min-height: 28px;
  opacity: 0.75;
}
.pages-deco:hover,
.pages-deco:focus-within {
  opacity: 1;
}
.pages-deco-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 0.875rem;
  cursor: pointer;
  padding: 4px 0;
}
.pages-deco-panel {
  flex-basis: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  border-radius: 12px;
  background: var(--oc-role-surface, #fff);
}
.pages-emoji {
  font-size: 22px;
  width: 36px;
  height: 36px;
  border: 0;
  background: transparent;
  border-radius: 8px;
  cursor: pointer;
}
.pages-emoji:hover {
  background: var(--oc-role-surface-container-high, #eef1f2);
}
.pages-swatch {
  width: 36px;
  height: 24px;
  border-radius: 8px;
  border: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  cursor: pointer;
}
</style>
