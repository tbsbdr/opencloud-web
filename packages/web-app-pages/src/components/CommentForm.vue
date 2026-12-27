<template>
  <form @submit.prevent="submit">
    <oc-textarea
      ref="input"
      v-model="text"
      :label="label"
      rows="3"
      @keydown.enter.meta.prevent="submit"
      @keydown.enter.ctrl.prevent="submit"
    />
    <div class="mt-2 flex flex-wrap justify-end gap-2">
      <slot />
      <oc-button appearance="filled" size="small" submit="submit" :disabled="!canSubmit">
        {{ submitLabel }}
      </oc-button>
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, unref, useTemplateRef } from 'vue'

const { label, submitLabel } = defineProps<{ label: string; submitLabel: string }>()
const emit = defineEmits<{ (e: 'submit', text: string): void }>()

const input = useTemplateRef<{ focus: () => void }>('input')
defineExpose({ focus: () => unref(input).focus() })

/** Whoever stores it also empties it. */
const text = defineModel<string>({ default: '' })
const canSubmit = computed(() => !!unref(text).trim())

function submit() {
  if (unref(canSubmit)) {
    emit('submit', unref(text).trim())
  }
}
</script>
