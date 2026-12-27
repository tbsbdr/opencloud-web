<template>
  <form class="flex flex-col gap-4" @submit.prevent="emit('submit', password)">
    <h1 class="m-0 text-xl" v-text="$gettext('This website is protected')" />
    <oc-text-input
      v-model="password"
      type="password"
      autocomplete="current-password"
      :label="$gettext('Password')"
      :error-message="isWrong ? $gettext('Incorrect password') : undefined"
    />
    <oc-button class="self-start" appearance="filled" submit="submit" :disabled="!password">
      {{ $gettext('Open') }}
    </oc-button>
  </form>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const { isWrong } = defineProps<{ isWrong: boolean }>()
const emit = defineEmits<{ (e: 'submit', password: string): void }>()
const password = ref('')
</script>
