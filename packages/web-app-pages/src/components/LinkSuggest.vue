<template>
  <div
    v-if="match"
    class="pages-suggest ext:absolute ext:z-10 ext:w-80 ext:rounded-lg ext:border ext:bg-role-surface ext:p-1 ext:shadow-lg"
    :style="{ top: `${pos.top}px`, left: `${pos.left}px` }"
    @mousedown.prevent
  >
    <ul
      :id="listId"
      role="listbox"
      :aria-label="$gettext('Link to a page or file')"
      class="ext:m-0 ext:list-none ext:p-0"
    >
      <li
        v-for="(o, i) in options"
        :id="`${listId}-${i}`"
        :key="o.key"
        role="option"
        :aria-selected="i === active"
        class="ext:flex ext:cursor-pointer ext:items-center ext:gap-2 ext:rounded-md ext:px-2 ext:py-1.5"
        :class="{ 'ext:bg-role-secondary-container': i === active }"
        @click="choose(i)"
        @mouseenter="active = i"
      >
        <resource-icon v-if="o.resource" :resource="o.resource" size="medium" />
        <oc-icon v-else name="add" fill-type="line" />
        <span class="ext:flex ext:min-w-0 ext:flex-col">
          <strong class="ext:truncate">{{ o.label }}</strong>
          <small class="ext:truncate ext:text-role-on-surface-variant">{{ o.hint }}</small>
        </span>
      </li>
      <li
        v-if="loading && !results.length"
        class="ext:px-2 ext:py-1.5 ext:text-role-on-surface-variant"
      >
        {{ $gettext('Searching …') }}
      </li>
      <li
        v-if="match.query.length < 2"
        role="presentation"
        class="ext:px-2 ext:py-1.5 ext:text-role-on-surface-variant"
      >
        {{ $gettext('Type the name of a page or file') }}
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, unref, useId, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { Editor } from '@tiptap/vue-3'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { ResourceIcon, useClientService, useMessages } from '@opencloud-eu/web-pkg'
import { dirname, pageTitle } from '../composables/pageTree'
import { usePagesFs } from '../composables/usePagesFs'

// `[[` opens a search over pages and files in all spaces; the link points at the file id
// (private link), so renaming or moving the target keeps it working.
const props = defineProps<{
  editor: Editor | null
  container: HTMLElement | null
  space: SpaceResource
  resource: Resource
}>()
const { $gettext } = useGettext()
const clientService = useClientService()
const fs = usePagesFs()
const { showErrorMessage } = useMessages()
const listId = `pages-suggest-${useId()}`

const match = ref<{ from: number; to: number; query: string } | null>(null)
const pos = ref({ top: 0, left: 0 })
const results = ref<Resource[]>([])
const loading = ref(false)
const active = ref(0)

const options = computed(() => [
  ...results.value.map((r) => ({
    key: r.id,
    resource: r,
    label: pageTitle(r.name),
    hint: dirname(r.path).replace(/^\//, '') || $gettext('Top level'),
    run: () => insert(pageTitle(r.name), r.privateLink)
  })),
  ...(unref(match)?.query
    ? [
        {
          key: 'new',
          resource: null,
          label: $gettext('New page "%{name}"', { name: unref(match).query }),
          hint: $gettext('next to this page'),
          run: createAndLink
        }
      ]
    : [])
])

function detect() {
  const editor = props.editor
  const sel = editor?.state.selection
  if (!editor || !sel?.empty || !props.container) {
    match.value = null
    return
  }
  const { $from } = sel
  const before = $from.parent.textBetween(Math.max(0, $from.parentOffset - 60), $from.parentOffset)
  const m = /\[\[([^[\]]*)$/.exec(before)
  if (!m) {
    match.value = null
    return
  }
  const query = m[1]
  if (query !== unref(match)?.query) {
    active.value = 0
    search(query)
  }
  match.value = { from: sel.from - m[0].length, to: sel.from, query }
  const c = editor.view.coordsAtPos(sel.from)
  const box = props.container.getBoundingClientRect()
  pos.value = { top: c.bottom - box.top + 6, left: c.left - box.left }
}

let timer: ReturnType<typeof setTimeout> | undefined
function search(query: string) {
  clearTimeout(timer)
  if (query.length < 2) {
    results.value = []
    return
  }
  loading.value = true
  timer = setTimeout(async () => {
    try {
      const q = query.replace(/["*]/g, '')
      const { resources } = await clientService.graphAuthenticated.search.queryResources(
        `name:"*${q}*"`,
        { limit: 8 }
      )
      if (unref(match)?.query === query) {
        results.value = resources as Resource[]
      }
    } catch {
      results.value = []
    } finally {
      loading.value = false
    }
  }, 200)
}

function insert(text: string, href: string, m = unref(match)) {
  if (!m || !props.editor) {
    return
  }
  props.editor
    .chain()
    .focus()
    .insertContentAt({ from: m.from, to: m.to }, [
      { type: 'text', text, marks: [{ type: 'link', attrs: { href } }] },
      { type: 'text', text: ' ' }
    ])
    .run()
  match.value = null
}
async function createAndLink() {
  // the typed [[query stays the place to link, even if the text changes while the page is created
  const m = unref(match)!
  try {
    const page = await fs.createPage(props.space, dirname(props.resource.path), m.query)
    insert(pageTitle(page.name), page.privateLink, m)
  } catch (e) {
    showErrorMessage({ title: $gettext('Page could not be created'), errors: [e as Error] })
  }
}
function choose(i: number) {
  unref(options)[i]?.run()
}

/** Called from the editor's keydown (capture), before ProseMirror sees the key. */
function handleKey(e: KeyboardEvent) {
  if (!unref(match) || !unref(options).length) {
    return false
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const n = unref(options).length
    active.value = (unref(active) + (e.key === 'ArrowDown' ? 1 : n - 1)) % n
  } else if (e.key === 'Enter' || e.key === 'Tab') {
    choose(unref(active))
  } else if (e.key === 'Escape') {
    match.value = null
  } else {
    return false
  }
  return true
}
defineExpose({ handleKey })

watch(
  () => props.editor,
  (editor, old) => {
    old?.off('transaction', detect)
    editor?.on('transaction', detect)
  },
  { immediate: true }
)
onBeforeUnmount(() => props.editor?.off('transaction', detect))
</script>
