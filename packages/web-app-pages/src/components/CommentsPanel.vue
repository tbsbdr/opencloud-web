<!-- the comments of the open page in the sidebar -->
<template>
  <div v-if="comments" ref="panel" tabindex="-1" class="flex flex-col gap-3 p-2">
    <section
      v-if="comments.draft"
      class="rounded-lg border border-role-primary p-3"
      :aria-label="$gettext('New comment')"
    >
      <p
        class="m-0 mb-2 line-clamp-2 border-s-2 border-role-outline-variant ps-2 text-xs text-role-on-surface-variant"
        v-text="comments.draft.quote"
      />
      <comment-form
        ref="draftForm"
        v-model="comments.draftText"
        :label="$gettext('New comment')"
        :submit-label="$gettext('Comment')"
        :save="comments.create"
      >
        <template #default="{ isSaving }">
          <oc-button
            appearance="outline"
            size="small"
            :disabled="isSaving"
            @click="comments.discardDraft"
          >
            {{ $gettext('Cancel') }}
          </oc-button>
        </template>
      </comment-form>
    </section>
    <p
      v-if="message"
      role="status"
      class="m-0 text-sm text-role-on-surface-variant"
      v-text="message"
    />
    <ul v-if="comments.openThreads.length" class="m-0 flex list-none flex-col gap-3 p-0">
      <li v-for="{ id, thread } in comments.openThreads" :key="id">
        <comment-thread
          v-model:answer="comments.answers[id]"
          :thread="thread"
          :can-write="comments.canWrite"
          :is-active="id === comments.activeId"
          :reply="(text) => comments.reply(id, text)"
          @select="comments.select(id)"
          @resolve="comments.resolve(id)"
        />
      </li>
    </ul>
    <details v-if="comments.resolvedThreads.length">
      <summary
        class="cursor-pointer text-sm"
        v-text="
          $gettext('Resolved (%{count})', { count: comments.resolvedThreads.length.toString() })
        "
      />
      <ul class="m-0 mt-3 flex list-none flex-col gap-3 p-0">
        <li v-for="{ id, thread } in comments.resolvedThreads" :key="id">
          <comment-thread :thread="thread" is-resolved />
        </li>
      </ul>
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed, unref, useTemplateRef, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import { useIntervalFn } from '@vueuse/core'
import CommentForm from './CommentForm.vue'
import CommentThread from './CommentThread.vue'
import { useOpenPage } from '../composables/useOpenPage'

const { $gettext } = useGettext()
const { openPage } = useOpenPage()
const comments = computed(() => unref(openPage)?.comments)

// others may have written something since the last time
watch(
  () => unref(comments)?.fileId,
  () => unref(comments)?.load(),
  { immediate: true }
)

const draftForm = useTemplateRef<InstanceType<typeof CommentForm>>('draftForm')
const panel = useTemplateRef<HTMLElement>('panel')
const { pause, resume } = useIntervalFn(focusDraft, 50, { immediate: false })
let attempts = 0
/** The sidebar can't take the focus while it opens and loads. */
function focusDraft() {
  unref(draftForm)?.focus()
  const hasFocus = document.activeElement?.matches('textarea')
  if (hasFocus || !unref(draftForm) || ++attempts >= 40) {
    pause()
  }
}
watch(
  [() => unref(comments)?.draft, draftForm],
  () => {
    attempts = 0
    resume()
    focusDraft()
  },
  { flush: 'post' }
)

// what had the focus is gone after a comment got stored or resolved
watch(
  [() => unref(comments)?.draft, () => unref(comments)?.resolvedThreads.length],
  () => {
    if (document.activeElement === document.body && !unref(comments)?.draft) {
      unref(panel)?.focus()
    }
  },
  { flush: 'post' }
)

const message = computed(() => {
  const { state, draft, openThreads, canWrite } = unref(comments)
  if (state === 'failed') {
    return $gettext('Comments could not be loaded')
  }
  if (state === 'loading' || draft || openThreads.length) {
    return ''
  }
  return canWrite
    ? $gettext('No open comments. Select some text to write one.')
    : $gettext('No open comments')
})
</script>
