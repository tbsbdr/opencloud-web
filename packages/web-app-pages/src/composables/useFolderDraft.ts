import { nextTick, shallowRef, unref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { useEventListener, useIntervalFn } from '@vueuse/core'
import { useGettext } from 'vue3-gettext'
import {
  HttpError,
  isShareSpaceResource,
  Resource,
  SpaceResource,
  urlJoin
} from '@opencloud-eu/web-client'
import { useClientService, useMessages, useResourcesStore } from '@opencloud-eu/web-pkg'
import type { TextEditorInstance } from '@opencloud-eu/web-pkg/editor'
import { indexFileNames } from '../helpers/pages'

// longer than an app waits for the collaboration server before it goes on without it
const handOverTimeout = 15_000
// how long an open menu or a focused control of the draft may delay the handover
const maxControlDelay = 3_000
const retryDelay = 10_000

/**
 * The page of a folder that has none yet. The user writes into a draft, the first change creates
 * the index file. The app of that file loads in the background meanwhile, and takes over the
 * content, the selection and the focus as soon as it is ready. Nobody has to wait for it.
 */
export function useFolderDraft({
  space,
  folder,
  draft,
  getAppEditor,
  onDone
}: {
  space: SpaceResource
  folder: () => Resource
  draft: TextEditorInstance
  /** the editor of the app that opens the created file, null until it is there */
  getAppEditor: () => TextEditorInstance | null
  /** the app shows the page from now on. `reload` if it has to load what got saved. */
  onDone: (options: { reload: boolean }) => void
}) {
  const { $gettext } = useGettext()
  const clientService = useClientService()
  const resourcesStore = useResourcesStore()
  const { showErrorMessage } = useMessages()

  const index = shallowRef<Resource>()
  let isOwnIndex = true
  let creation: Promise<void> | null = null
  let createdAt = 0
  let failedAt = 0
  let isDone = false
  let savedContent: string | null = null
  let saving: Promise<boolean> | null = null

  // the folder can get another name meanwhile
  function getPath() {
    return urlJoin(folder().path, indexFileNames[0])
  }

  function hasText() {
    const editor = unref(draft.editor)
    return !!editor && !editor.isEmpty
  }

  function hasContent() {
    return hasText() || Object.keys(unref(draft.properties)).length > 0
  }

  function showFile(resource: Resource) {
    if (isShareSpaceResource(space)) {
      resource.remoteItemId = space.id
    }
    index.value = resource
    // the view opens its app once it is there
    resourcesStore.upsertResource(resource)
  }

  async function createIndex() {
    try {
      showFile(
        await clientService.webdav.putFileContents(space, { path: getPath(), overwrite: false })
      )
    } catch (error) {
      if (!(error instanceof HttpError) || error.statusCode !== 412) {
        throw error
      }
      // somebody else was faster, the draft gets added to their page
      isOwnIndex = false
      showFile(await clientService.webdav.getFileInfo(space, { path: getPath() }))
    }
    createdAt = Date.now()
  }

  function ensureIndex() {
    creation ??= createIndex().catch((error) => {
      creation = null
      failedAt = Date.now()
      throw error
    })
    return creation
  }

  function showSaveError(error: Error) {
    console.error(error)
    showErrorMessage({ title: $gettext('Failed to save the page'), errors: [error] })
  }

  /** has to be called when the draft changed */
  async function onChange() {
    if (isDone || creation || !hasContent() || Date.now() - failedAt < retryDelay) {
      return
    }
    try {
      await ensureIndex()
    } catch (error) {
      showSaveError(error)
    }
  }

  /** Saves a draft the app didn't take over yet. Resolves to false if it has to stay open. */
  function save() {
    // a second call has to wait for the same result, both would write the same version
    saving ??= saveDraft().finally(() => {
      saving = null
    })
    return saving
  }

  async function saveDraft() {
    if (isDone || (!creation && !hasContent())) {
      return true
    }
    try {
      await ensureIndex()
      // the user can go on writing while it gets saved
      while (!isDone && draft.getContent() !== savedContent) {
        if (!isOwnIndex) {
          throw new Error($gettext('Somebody else just created this page. Please try again.'))
        }
        const content = draft.getContent()
        const saved = await clientService.webdav.putFileContents(space, {
          path: getPath(),
          content,
          previousEntityTag: unref(index).etag
        })
        savedContent = content
        showFile(saved)
      }
      return true
    } catch (error) {
      showSaveError(error)
      return false
    }
  }

  function finish(options: { reload: boolean }) {
    isDone = true
    onDone(options)
  }

  // moving on now would interrupt the user, e.g. in a menu or while composing a character
  function isBusy() {
    const { view, storage } = unref(draft.editor)
    // the text that filters an open menu
    if (view.composing || view.dom.querySelector('.text-editor-slash-filter, .suggestion')) {
      return true
    }
    // the brackets of a link become the link soon
    if (storage.linkSuggestions?.pendingLinks) {
      return true
    }
    const active = document.activeElement
    const isInControl = !!active?.closest('.files-pages') && !view.dom.contains(active as Node)
    return isInControl && Date.now() - createdAt < maxControlDelay
  }

  function handOver() {
    const app = getAppEditor()
    const from = unref(draft.editor)
    const to = unref(app.editor)
    const hadFocus = from.view.hasFocus()
    const { from: start, to: end } = from.state.selection

    if (to.isEmpty) {
      to.chain().setContent(from.getJSON()).setTextSelection({ from: start, to: end }).run()
    } else if (hasText()) {
      to.chain()
        .insertContentAt(to.state.doc.content.size, from.getJSON().content)
        .setTextSelection(to.state.doc.content.size)
        .run()
    }
    // e.g. the icon, unless somebody else already chose one
    Object.entries(unref(draft.properties))
      .filter(([name]) => !(name in unref(app.properties)))
      .forEach(([name, value]) => app.setProperty(name, value))
    finish({ reload: false })
    return hadFocus ? to : null
  }

  function isAppReady() {
    const app = getAppEditor()
    return !!unref(app?.editor) && !unref(app.readonly)
  }

  const { pause, resume } = useIntervalFn(checkApp, 50, { immediate: false })

  async function checkApp() {
    if (isDone) {
      pause()
      return
    }
    // the app knows nothing of a draft that got saved here, e.g. to rename the folder
    if (savedContent === null && !saving && isAppReady()) {
      if (isBusy()) {
        return
      }
      pause()
      const focusTarget = handOver()
      // hidden elements take no focus, the app shows up with this flush. no waiting beyond that, a
      // key pressed while nothing has the focus would be lost.
      await nextTick()
      focusTarget?.view.focus()
      return
    }
    if (savedContent !== null || Date.now() - createdAt > handOverTimeout) {
      pause()
      if (await save()) {
        finish({ reload: true })
      } else {
        createdAt = Date.now()
        resume()
      }
    }
  }
  watch(index, () => resume(), { once: true })

  /** the page of somebody else showed up, an untouched draft makes room for it */
  function onPageAppeared() {
    if (!creation && !hasContent()) {
      finish({ reload: false })
    } else {
      onChange()
    }
  }

  onBeforeRouteLeave(save)
  onBeforeRouteUpdate((to, from) => {
    return to.path === from.path && to.query.pageId === from.query.pageId ? true : save()
  })
  useEventListener(window, 'beforeunload', (event) => {
    if (!isDone && hasContent() && draft.getContent() !== savedContent) {
      event.preventDefault()
    }
  })

  return { onChange, onPageAppeared, save }
}
