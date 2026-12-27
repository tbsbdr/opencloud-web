<template>
  <form @submit.prevent="submit">
    <oc-textarea
      ref="input"
      v-model="text"
      :label="label"
      rows="3"
      :read-only="isSaving"
      @keydown.enter.meta.prevent="submit"
      @keydown.enter.ctrl.prevent="submit"
    />
    <div class="mt-2 flex flex-wrap justify-end gap-2">
      <slot :is-saving="isSaving" />
      <oc-button appearance="filled" size="small" submit="submit" :disabled="!canSubmit">
        {{ submitLabel }}
      </oc-button>
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, ref, unref, useTemplateRef } from 'vue'

const { label, submitLabel, save } = defineProps<{
  label: string
  submitLabel: string
  /** Resolves to false if it failed. */
  save: (text: string) => Promise<boolean>
}>()

const input = useTemplateRef<{ focus: () => void }>('input')
defineExpose({ focus: () => unref(input).focus() })

/** Whoever stores it also empties it. */
const text = defineModel<string>({ default: '' })
const isSaving = ref(false)
const canSubmit = computed(() => !!unref(text).trim() && !unref(isSaving))

async function submit() {
  if (!unref(canSubmit)) {
    return
  }
  isSaving.value = true
  try {
    await save(unref(text).trim())
  } finally {
    isSaving.value = false
  }
}
</script>
