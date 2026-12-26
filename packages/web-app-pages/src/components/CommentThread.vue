<template>
  <article
    tabindex="-1"
    class="rounded-lg border p-3"
    :class="isActive ? 'border-role-primary' : 'border-role-outline-variant'"
  >
    <p v-if="isResolved" :class="quoteClass" v-text="thread.quote" />
    <button
      v-else
      type="button"
      class="w-full cursor-pointer text-start"
      :class="quoteClass"
      :aria-expanded="isActive"
      @click="$emit('select')"
      v-text="thread.quote"
    />
    <div v-for="message in thread.messages" :key="message.id" class="mt-2 text-sm">
      <span class="font-semibold" v-text="message.author" />
      <time
        class="ms-2 text-xs text-role-on-surface-variant"
        :datetime="message.at"
        v-text="formatDate(message.at)"
      />
      <p class="m-0 mt-1 whitespace-pre-wrap wrap-anywhere" v-text="message.text" />
    </div>
    <comment-form
      v-if="isActive && canWrite"
      v-model="answer"
      class="mt-3"
      :label="$gettext('Reply')"
      :submit-label="$gettext('Reply')"
      :save="reply"
    >
      <oc-button appearance="outline" size="small" @click="$emit('resolve')">
        <oc-icon name="check" fill-type="line" size="small" />
        {{ $gettext('Resolve') }}
      </oc-button>
    </comment-form>
  </article>
</template>

<script setup lang="ts">
import { useGettext } from 'vue3-gettext'
import { formatRelativeDateFromJSDate } from '@opencloud-eu/web-pkg'
import type { CommentThread } from '../helpers/comments'
import CommentForm from './CommentForm.vue'

const {
  thread,
  canWrite = false,
  isActive = false,
  isResolved = false,
  reply = undefined
} = defineProps<{
  thread: CommentThread
  canWrite?: boolean
  /** Whether the user looks at this one, it can be answered then. */
  isActive?: boolean
  isResolved?: boolean
  reply?: (text: string) => Promise<boolean>
}>()

defineEmits<{ (e: 'select'): void; (e: 'resolve'): void }>()

/** what the user writes, not stored yet */
const answer = defineModel<string>('answer', { default: '' })

const { $gettext, current } = useGettext()

const quoteClass =
  'm-0 line-clamp-2 border-s-2 border-role-outline-variant ps-2 text-xs text-role-on-surface-variant'

function formatDate(date: string) {
  return formatRelativeDateFromJSDate(new Date(date), current)
}
</script>
