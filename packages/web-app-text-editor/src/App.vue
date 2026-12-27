<template>
  <div class="oc-text-editor size-full" :class="{ 'overflow-auto': isReadOnly && !isInline }">
    <TextEditorProvider :editor="textEditor">
      <TextEditorToolbar v-if="!isReadOnly && !isInline" />
      <TextEditorSelectionToolbar v-if="!isReadOnly && isInline" />
      <TextEditorContent :class="{ 'overflow-visible!': isInline }" />
    </TextEditorProvider>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, toRef, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import { isShareSpaceResource } from '@opencloud-eu/web-client'
import {
  useAuthStore,
  useEmbeddedAppContext,
  useFileLinkSuggestions,
  useMentionUsers,
  type YjsEditorSlotProps
} from '@opencloud-eu/web-pkg'
import {
  useTextEditor,
  TextEditorProvider,
  TextEditorContent,
  TextEditorSelectionToolbar,
  TextEditorToolbar,
  type ContentType,
  type TextEditorLinkSuggestionOptions,
  type TextEditorMentionsOptions
} from '@opencloud-eu/web-pkg/editor'
import { detectContentType } from './yjs'

const { ydoc, awareness, isReadOnly, resource, space, yjsStatus } =
  defineProps<YjsEditorSlotProps>()

const emit = defineEmits<{
  (e: 'register:onSaveCallback', value: (content: unknown) => Promise<void>): void
}>()

const { $gettext } = useGettext()
const authStore = useAuthStore()

const contentType = computed<ContentType>(() => {
  return detectContentType(resource)
})

const isRichText = computed(() => ['markdown', 'tiptap-json'].includes(unref(contentType)))

const embeddedContext = useEmbeddedAppContext()
// code and plain text keep their own scrollbar, their lines don't wrap
const isInline = computed(() => !!embeddedContext?.isInline && unref(isRichText))

const placeholder = computed(() => {
  if (isReadOnly || !unref(isRichText)) {
    return undefined
  }
  return $gettext('Write or type / for formatting options...')
})

const mentionsEnabled = authStore.userContextReady && unref(isRichText)

let linkSuggestions: TextEditorLinkSuggestionOptions | undefined
if (authStore.userContextReady && unref(isRichText)) {
  const { getLinkSuggestions } = useFileLinkSuggestions({
    space: () => space,
    resource: () => resource
  })
  linkSuggestions = { getItems: getLinkSuggestions }
}

let mentions: TextEditorMentionsOptions | undefined
if (mentionsEnabled) {
  const { getMentionUsers, notifyMentionedUsers, ownMentionLabel, selectMentionUser } =
    useMentionUsers({
      space: toRef(() => space),
      resource: toRef(() => resource)
    })

  emit('register:onSaveCallback', (content) =>
    notifyMentionedUsers(typeof content === 'string' ? content : undefined)
  )

  mentions = {
    getItems: getMentionUsers,
    onSelect: selectMentionUser,
    highlightLabels: [unref(ownMentionLabel)].filter(Boolean),
    // sharees can't list all grants of a share
    hint: isShareSpaceResource(space)
      ? $gettext('This list may be incomplete for privacy reasons')
      : undefined
  }
}

const textEditor = useTextEditor({
  ariaLabel: () => embeddedContext?.label?.() || resource.name,
  contentType: unref(contentType),
  currentResource: toRef(() => resource),
  readonly: () => isReadOnly,
  placeholder: unref(placeholder),
  ydoc,
  awareness,
  yjsStatus: () => yjsStatus,
  mentions,
  linkSuggestions,
  tableOfContents: unref(isRichText)
})

if (embeddedContext) {
  onMounted(() => {
    embeddedContext.editor.value = textEditor
  })
  onBeforeUnmount(() => {
    embeddedContext.editor.value = null
  })
}
</script>
