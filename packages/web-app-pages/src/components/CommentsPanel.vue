<template>
  <aside
    ref="root"
    class="pages-comments"
    role="dialog"
    :aria-label="$gettext('Comments')"
    @keydown.esc.stop="$emit('close')"
  >
    <header class="pages-comments-head">
      <h2 v-text="$gettext('Comments')" />
      <oc-button appearance="raw" :aria-label="$gettext('Close')" @click="$emit('close')">
        <oc-icon name="close" />
      </oc-button>
    </header>

    <form v-if="draft" class="pages-thread active" @submit.prevent="submitNew">
      <blockquote>{{ draft.quote }}</blockquote>
      <oc-textarea
        ref="draftInput"
        v-model="draftText"
        :label="$gettext('New comment')"
        @keydown.enter.meta.prevent="submitNew"
        @keydown.enter.ctrl.prevent="submitNew"
      />
      <div class="pages-thread-actions">
        <oc-button appearance="outline" size="small" @click="$emit('cancel')">{{
          $gettext('Cancel')
        }}</oc-button>
        <oc-button appearance="filled" size="small" submit="submit" :disabled="!draftText.trim()">
          {{ $gettext('Comment') }}
        </oc-button>
      </div>
    </form>

    <p
      v-if="!draft && !open.length"
      class="pages-comments-empty"
      v-text="$gettext('No open comments. Select text and choose Comment.')"
    />

    <article
      v-for="[id, t] in open"
      :key="id"
      class="pages-thread"
      :class="{ active: id === activeId }"
      @click="$emit('select', id)"
    >
      <!-- the thread is selected with a click anywhere; the quote is its keyboard handle -->
      <button
        type="button"
        class="pages-quote"
        :aria-expanded="id === activeId"
        @click.stop="$emit('select', id)"
      >
        {{ t.quote }}
      </button>
      <div v-for="m in t.messages" :key="m.id" class="pages-message">
        <strong>{{ m.author }}</strong>
        <time :datetime="m.at">{{ when(m.at) }}</time>
        <p>{{ m.text }}</p>
      </div>
      <form v-if="id === activeId" class="pages-reply" @submit.prevent="submitReply(id)">
        <oc-text-input v-model="replyText" :label="$gettext('Reply')" @click.stop />
        <div class="pages-thread-actions">
          <oc-button appearance="raw" size="small" @click.stop="$emit('resolve', id)">
            <oc-icon name="check" fill-type="line" size="small" /> {{ $gettext('Resolve') }}
          </oc-button>
          <oc-button appearance="filled" size="small" submit="submit" :disabled="!replyText.trim()">
            {{ $gettext('Reply') }}
          </oc-button>
        </div>
      </form>
    </article>

    <details v-if="resolved.length" class="pages-resolved">
      <summary>{{ $gettext('Resolved (%{count})', { count: String(resolved.length) }) }}</summary>
      <article v-for="[id, t] in resolved" :key="id" class="pages-thread">
        <blockquote>{{ t.quote }}</blockquote>
        <p class="pages-message">{{ t.messages[0]?.author }}: {{ t.messages[0]?.text }}</p>
      </article>
    </details>
  </aside>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, unref, useTemplateRef, watch, type Ref } from 'vue'
import { useGettext } from 'vue3-gettext'
import { formatRelativeDateFromJSDate } from '@opencloud-eu/web-pkg'
import type { CommentThreads } from '../composables/comments'
import { useDialogFocus } from '../composables/dialogFocus'

const props = defineProps<{
  threads: CommentThreads
  order: string[]
  activeId: string | null
  draft: { quote: string } | null
  // functions instead of emits: the input is only cleared once the comment is saved
  create: (text: string) => Promise<boolean>
  reply: (id: string, text: string) => Promise<boolean>
}>()
defineEmits<{
  (e: 'close'): void
  (e: 'cancel'): void
  (e: 'select', id: string): void
  (e: 'resolve', id: string): void
}>()
const { current } = useGettext()
useDialogFocus(useTemplateRef<HTMLElement>('root'))
const draftText = ref('')
const replyText = ref('')
const draftInput = ref<{ $el: HTMLElement } | null>(null)

// open threads in document order; threads whose text was deleted come last
const open = computed(() =>
  Object.entries(props.threads)
    .filter(([, t]) => !t.resolved)
    .sort(([a], [b]) => rank(a) - rank(b))
)
const resolved = computed(() => Object.entries(props.threads).filter(([, t]) => t.resolved))
function rank(id: string) {
  const i = props.order.indexOf(id)
  return i < 0 ? Infinity : i
}
function when(at: string) {
  return formatRelativeDateFromJSDate(new Date(at), current)
}
// one save at a time: ⌘↵ reaches both the textarea and the form
const saving = ref(false)
async function save(input: Ref<string>, send: (text: string) => Promise<boolean>) {
  const text = unref(input).trim()
  if (!text || unref(saving)) {
    return
  }
  saving.value = true
  try {
    if (await send(text)) {
      input.value = ''
    }
  } finally {
    saving.value = false
  }
}
function submitNew() {
  return save(draftText, props.create)
}
function submitReply(id: string) {
  return save(replyText, (text) => props.reply(id, text))
}
watch(
  () => props.draft,
  async (d) => {
    if (d) {
      await nextTick()
      draftInput.value?.$el.querySelector('textarea')?.focus()
    }
  },
  { immediate: true }
)
</script>

<style scoped>
.pages-comments {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 360px;
  max-width: 100%;
  z-index: 20;
  overflow: auto;
  box-sizing: border-box;
  padding: 0 16px 16px;
  background: var(--oc-role-surface, #fff);
  border-inline-start: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  box-shadow: -12px 0 32px rgba(0, 0, 0, 0.1);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.pages-comments-head {
  position: sticky;
  top: 0;
  background: inherit;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 0 4px;
}
.pages-comments-head h2 {
  font-size: 1rem;
  margin: 0;
}
.pages-comments-empty {
  opacity: 0.75;
  font-size: 0.875rem;
}
.pages-thread {
  border: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  border-radius: 12px;
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  cursor: pointer;
}
.pages-thread.active {
  border-color: rgb(224 176 0);
  box-shadow: 0 0 0 1px rgb(224 176 0);
  cursor: default;
}
.pages-quote {
  width: 100%;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;
}
.pages-thread :is(blockquote, .pages-quote) {
  margin: 0;
  padding-inline-start: 8px;
  border-inline-start: 3px solid rgb(224 176 0);
  font-size: 0.75rem;
  opacity: 0.8;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.pages-message {
  font-size: 0.875rem;
}
.pages-message time {
  margin-inline-start: 8px;
  font-size: 0.75rem;
  opacity: 0.7;
}
.pages-message p {
  margin: 4px 0 0;
  white-space: pre-wrap;
}
.pages-thread-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.pages-resolved summary {
  cursor: pointer;
  font-size: 0.875rem;
  font-weight: 600;
  padding: 4px 0;
}
.pages-resolved .pages-thread {
  margin-top: 8px;
  cursor: default;
  opacity: 0.8;
}
</style>
