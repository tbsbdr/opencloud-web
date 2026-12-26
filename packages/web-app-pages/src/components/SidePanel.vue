<template>
  <!-- right-hand panel over the page; Escape and the close button leave it -->
  <aside
    ref="root"
    role="dialog"
    :aria-label="title"
    class="ext:absolute ext:inset-y-0 ext:end-0 ext:z-20 ext:flex ext:max-w-full ext:flex-col ext:gap-4 ext:overflow-auto ext:border-s ext:bg-role-surface ext:px-4 ext:pb-4 ext:shadow-lg"
    :class="wide ? 'ext:w-[480px]' : 'ext:w-[360px]'"
    @keydown.esc.stop="$emit('close')"
  >
    <header
      class="ext:sticky ext:top-0 ext:z-10 ext:flex ext:items-center ext:justify-between ext:bg-role-surface ext:pt-3 ext:pb-1"
    >
      <h2 class="ext:m-0 ext:text-base ext:font-semibold" v-text="title" />
      <oc-button appearance="raw" :aria-label="$gettext('Close')" @click="$emit('close')">
        <oc-icon name="close" />
      </oc-button>
    </header>
    <slot />
  </aside>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useDialogFocus } from '../composables/dialogFocus'

const { wide = false } = defineProps<{ title: string; wide?: boolean }>()
defineEmits<{ (e: 'close'): void }>()
useDialogFocus(useTemplateRef<HTMLElement>('root'))
</script>
