<!-- a click anywhere on it picks the comment, the button in it does so for the keyboard -->
<template>
  <article
    tabindex="-1"
    class="rounded-lg border p-3"
    :class="[
      isActive ? 'border-role-primary' : 'border-role-outline-variant',
      { 'cursor-pointer hover:border-role-outline': !isActive && !isResolved }
    ]"
    @click="onClick"
  >
    <p v-if="isResolved" :class="quoteClass" v-text="thread.quote" />
    <button
      v-else
      type="button"
      class="w-full cursor-pointer text-start"
      :class="quoteClass"
      :aria-expanded="isActive"
      v-text="thread.quote"
    />
    <div v-for="message in messages" :key="message.id" class="mt-2 text-sm">
      <span class="font-semibold" v-text="message.author" />
      <time
        class="ms-2 text-xs text-role-on-surface-variant"
        :datetime="message.at"
        v-text="formatDate(message.at)"
      />
      <comment-text :nodes="message.nodes" />
    </div>
    <comment-form
      v-if="isActive && canWrite"
      ref="form"
      v-model="answer"
      class="mt-3"
      :label="$gettext('Reply')"
      :submit-label="$gettext('Reply')"
      @submit="$emit('reply', $event)"
    >
      <oc-button appearance="outline" size="small" @click="$emit('resolve')">
        <oc-icon name="check" fill-type="line" size="small" />
        {{ $gettext('Resolve') }}
      </oc-button>
    </comment-form>
  </article>
</template>

<script setup lang="ts">
import { computed, nextTick, unref, useTemplateRef } from 'vue'
import { useGettext } from 'vue3-gettext'
import { formatRelativeDateFromJSDate } from '@opencloud-eu/web-pkg'
import { useNoteConverter } from '@opencloud-eu/web-pkg/editor'
import type { CommentThread } from '../helpers/comments'
import CommentForm from './CommentForm.vue'
import CommentText from './CommentText.vue'

const {
  thread,
  canWrite = false,
  isActive = false,
  isResolved = false
} = defineProps<{
  thread: CommentThread
  canWrite?: boolean
  /** Whether the user looks at this one, it can be answered then. */
  isActive?: boolean
  isResolved?: boolean
}>()

const emit = defineEmits<{
  (e: 'select'): void
  (e: 'resolve'): void
  (e: 'reply', text: string): void
}>()

/** what the user writes, not stored yet */
const answer = defineModel<string>('answer', { default: '' })

const { $gettext, current } = useGettext()

const quoteClass =
  'm-0 line-clamp-2 border-s-2 border-role-outline-variant ps-2 text-xs text-role-on-surface-variant'

const { markdownToNote } = useNoteConverter()
const messages = computed(() =>
  thread.messages.map((message) => ({
    ...message,
    nodes: markdownToNote(message.text).content ?? []
  }))
)

const form = useTemplateRef<InstanceType<typeof CommentForm>>('form')
async function onClick({ target }: MouseEvent) {
  const isButton = !!(target as HTMLElement).closest('button[aria-expanded]')
  // who selects some of the text wants to copy it
  const isSelecting = !isButton && getSelection()?.isCollapsed === false
  if (isResolved || isSelecting || (isActive && !isButton)) {
    return
  }
  emit('select')
  await nextTick()
  unref(form)?.focus()
}

function formatDate(date: string) {
  return formatRelativeDateFromJSDate(new Date(date), current)
}
</script>
