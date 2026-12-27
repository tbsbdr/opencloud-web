<template>
  <form class="flex flex-col gap-4" @submit.prevent="submit">
    <p
      class="m-0 text-sm"
      v-text="
        $gettext(
          'Connect your own AI to work on your texts: a local Ollama, your company model or OpenAI.'
        )
      "
    />
    <oc-text-input
      v-model="url"
      :label="$gettext('Address')"
      placeholder="http://localhost:11434/v1"
      :error-message="urlError"
      :description-message="$gettext('Of an OpenAI-compatible service, up to the API version.')"
    />
    <oc-text-input v-model="model" :label="$gettext('Model')" placeholder="llama3.2" />
    <oc-text-input
      v-model="key"
      type="password"
      autocomplete="off"
      :label="$gettext('API key')"
      :description-message="$gettext('Optional, local services like Ollama need none.')"
    />
    <p
      class="m-0 text-xs text-role-on-surface-variant"
      v-text="
        $gettext(
          'Texts go straight from this browser to the service. The settings, key included, are kept in this browser only. Your administrator may have to allow the address in the security policy (CSP).'
        )
      "
    />
    <input type="submit" class="hidden" />
  </form>
</template>

<script setup lang="ts">
import { computed, ref, unref, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { Modal } from '@opencloud-eu/web-pkg'
import { useAi } from '../composables/useAi'

defineProps<{ modal: Modal }>()
const emit = defineEmits<{
  (e: 'confirm'): void
  (e: 'update:confirmDisabled', value: boolean): void
}>()

const { $gettext } = useGettext()
const { settings } = useAi()
const url = ref(unref(settings).url)
const model = ref(unref(settings).model)
const key = ref(unref(settings).key)

const urlError = computed(() => {
  const value = unref(url).trim()
  return !value || (/^https?:\/\//i.test(value) && URL.canParse(value))
    ? ''
    : $gettext('Enter an address that starts with https:// or http://')
})
watch(urlError, (error) => emit('update:confirmDisabled', !!error))

function submit() {
  if (!unref(urlError)) {
    emit('confirm')
  }
}

// the modal waits for a promise
function onConfirm() {
  settings.value = {
    ...unref(settings),
    url: unref(url).trim(),
    model: unref(model).trim(),
    key: unref(key).trim()
  }
  return Promise.resolve()
}
defineExpose({ onConfirm })
</script>
