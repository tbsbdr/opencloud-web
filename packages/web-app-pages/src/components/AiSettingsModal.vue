<template>
  <form class="ext:flex ext:flex-col ext:gap-4" @submit.prevent="$emit('confirm')">
    <p class="ext:m-0 ext:text-sm" v-text="intro" />
    <oc-text-input
      v-model="url"
      :label="$gettext('Address')"
      placeholder="http://localhost:11434/v1"
      :description-message="$gettext('Of an OpenAI-compatible service, up to the API version.')"
    />
    <oc-text-input v-model="model" :label="$gettext('Model')" placeholder="llama3.2" />
    <oc-text-input
      v-model="key"
      type="password"
      autocomplete="off"
      :label="$gettext('API key')"
      :description-message="$gettext('Optional; local services like Ollama need none.')"
    />
    <p class="ext:m-0 ext:text-xs ext:text-role-on-surface-variant" v-text="privacy" />
    <input type="submit" class="ext:hidden" />
  </form>
</template>

<script setup lang="ts">
import { ref, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { Modal } from '@opencloud-eu/web-pkg'
import { useAi } from '../composables/ai'

defineProps<{ modal: Modal }>()
defineEmits<{ (e: 'confirm'): void }>()
const { $gettext } = useGettext()
const { settings, save } = useAi()
const url = ref(unref(settings).url)
const model = ref(unref(settings).model)
const key = ref(unref(settings).key)

const intro = $gettext(
  'Connect your own AI to summarize, rewrite, translate or continue text: a local Ollama, your company model or OpenAI.'
)
const privacy = $gettext(
  'Text goes straight from this browser to the service and is not stored in OpenCloud. The settings, key included, are kept in this browser only. Your administrator may have to allow the address in the security policy (CSP).'
)

// the modal wrapper runs onConfirm as a loading task, which expects a promise
function onConfirm() {
  save({ url: unref(url), model: unref(model), key: unref(key) })
  return Promise.resolve()
}
defineExpose({ onConfirm })
</script>
