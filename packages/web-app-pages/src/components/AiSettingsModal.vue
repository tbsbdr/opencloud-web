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
    <div>
      <oc-switch
        v-model:checked="autoOrganize"
        :label="$gettext('Name and sort new pages automatically')"
      />
      <p
        class="m-0 mt-1 text-xs text-role-on-surface-variant"
        v-text="
          $gettext(
            'Once you leave a page without a name, it gets one. A quick page also gets a place in a private folder. You get asked first if it fits better where others can see it.'
          )
        "
      />
    </div>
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
import { type Modal, useUserStore } from '@opencloud-eu/web-pkg'
import { useAi } from '../composables/useAi'
import { forgetNewPages } from '../helpers/newPages'

defineProps<{ modal: Modal }>()
const emit = defineEmits<{
  (e: 'confirm'): void
  (e: 'update:confirmDisabled', value: boolean): void
}>()

const { $gettext } = useGettext()
const userStore = useUserStore()
const { settings } = useAi()
const url = ref(unref(settings).url)
const model = ref(unref(settings).model)
const key = ref(unref(settings).key)
const autoOrganize = ref(unref(settings).autoOrganize)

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
  // what was there before stays as it is
  if (unref(autoOrganize) && !unref(settings).autoOrganize) {
    forgetNewPages(userStore.user.id)
  }
  settings.value = {
    ...unref(settings),
    url: unref(url).trim(),
    model: unref(model).trim(),
    key: unref(key).trim(),
    autoOrganize: unref(autoOrganize)
  }
  return Promise.resolve()
}
defineExpose({ onConfirm })
</script>
