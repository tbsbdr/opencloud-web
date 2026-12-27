import { ref, shallowRef, unref } from 'vue'
import { HttpError, Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useMessages, useResourcesStore } from '@opencloud-eu/web-pkg'
import type { TextEditorInstance } from '@opencloud-eu/web-pkg/editor'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { mock } from 'vitest-mock-extended'
import { useFolderDraft } from '../../../src/composables/useFolderDraft'

vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  onBeforeRouteLeave: vi.fn(),
  onBeforeRouteUpdate: vi.fn()
}))

const space = { id: 'space-1', driveType: 'personal' } as SpaceResource
const folder = { id: 'f', name: 'a', path: '/a' } as Resource
const index = { id: 'i', fileId: 'i', name: '_index.ocnote', path: '/a/_index.ocnote', etag: 'v1' }

function httpError(statusCode: number) {
  return new HttpError('', mock<Response>(), statusCode)
}

describe('useFolderDraft', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('creates no file as long as nothing is written', async () => {
    const { onChange, save, webdav } = getWrapper({ content: '' })
    await onChange()
    expect(await save()).toBe(true)
    expect(webdav.putFileContents).not.toHaveBeenCalled()
  })
  it('creates the index file once with the first change', async () => {
    const { onChange, webdav } = getWrapper()
    await Promise.all([onChange(), onChange()])
    expect(webdav.putFileContents).toHaveBeenCalledExactlyOnceWith(space, {
      path: '/a/_index.ocnote',
      overwrite: false
    })
    expect(useResourcesStore().upsertResource).toHaveBeenCalledWith(index)
  })
  it('hands the content over once the app is ready', async () => {
    const { onChange, openApp, onDone } = getWrapper()
    await onChange()
    await vi.advanceTimersByTimeAsync(200)
    expect(onDone).not.toHaveBeenCalled()

    const { chain } = openApp()
    await vi.advanceTimersByTimeAsync(200)
    expect(chain.setContent).toHaveBeenCalledExactlyOnceWith({ content: ['text'] })
    expect(onDone).toHaveBeenCalledExactlyOnceWith({ reload: false })
  })
  it('creates the page for an icon and hands it over', async () => {
    const { onChange, openApp, webdav } = getWrapper({ content: '', properties: { icon: '🚀' } })
    await onChange()
    expect(webdav.putFileContents).toHaveBeenCalledTimes(1)
    const { chain, setProperty } = openApp({ isEmpty: false })
    await vi.advanceTimersByTimeAsync(200)
    expect(setProperty).toHaveBeenCalledExactlyOnceWith('icon', '🚀')
    expect(chain.insertContentAt).not.toHaveBeenCalled()
  })
  it('keeps the icon somebody else chose meanwhile', async () => {
    const { onChange, openApp } = getWrapper({ properties: { icon: '🚀' } })
    await onChange()
    const { setProperty } = openApp({ properties: { icon: '🌍' } })
    await vi.advanceTimersByTimeAsync(200)
    expect(setProperty).not.toHaveBeenCalled()
  })
  it('waits for an open menu and for the link it creates', async () => {
    const { onChange, openApp, onDone, dom, storage } = getWrapper()
    dom.innerHTML = '<span class="suggestion">[[pl</span>'
    await onChange()
    openApp()
    await vi.advanceTimersByTimeAsync(200)
    expect(onDone).not.toHaveBeenCalled()

    dom.innerHTML = ''
    storage.linkSuggestions.pendingLinks = 1
    await vi.advanceTimersByTimeAsync(200)
    expect(onDone).not.toHaveBeenCalled()

    storage.linkSuggestions.pendingLinks = 0
    await vi.advanceTimersByTimeAsync(200)
    expect(onDone).toHaveBeenCalledOnce()
  })
  it('adds the content to the page somebody else created meanwhile', async () => {
    const { onChange, openApp, webdav } = getWrapper()
    webdav.putFileContents.mockRejectedValue(httpError(412))
    webdav.getFileInfo.mockResolvedValue(index as Resource)
    await onChange()

    const { chain } = openApp({ isEmpty: false })
    await vi.advanceTimersByTimeAsync(200)
    expect(chain.setContent).not.toHaveBeenCalled()
    expect(chain.insertContentAt).toHaveBeenCalledExactlyOnceWith(7, ['text'])
  })
  it('saves the content when the user leaves before the app is ready', async () => {
    const { save, webdav } = getWrapper()
    expect(await save()).toBe(true)
    expect(webdav.putFileContents).toHaveBeenLastCalledWith(space, {
      path: '/a/_index.ocnote',
      content: 'text',
      previousEntityTag: 'v1'
    })
  })
  it('saves once for two questions at the same time', async () => {
    const { save, webdav } = getWrapper()
    expect(await Promise.all([save(), save()])).toEqual([true, true])
    // one creates the file, one writes the text
    expect(webdav.putFileContents).toHaveBeenCalledTimes(2)
  })
  it('saves what gets written while it saves', async () => {
    const { save, webdav, write } = getWrapper()
    webdav.putFileContents.mockImplementation((_space, { content }) => {
      if (content === 'text') {
        write('text and more')
      }
      return Promise.resolve(index as Resource)
    })
    await save()
    expect(webdav.putFileContents).toHaveBeenLastCalledWith(
      space,
      expect.objectContaining({ content: 'text and more' })
    )
  })
  it('lets the app load again after the draft got saved', async () => {
    const { save, openApp, onDone } = getWrapper()
    const { chain } = openApp()
    await save()
    await vi.advanceTimersByTimeAsync(200)
    expect(chain.setContent).not.toHaveBeenCalled()
    expect(onDone).toHaveBeenCalledExactlyOnceWith({ reload: true })
  })
  it('follows the folder to another name', async () => {
    const { save, renameFolder, write, webdav } = getWrapper()
    await save()
    renameFolder('/b')
    write('more')
    await save()
    expect(webdav.putFileContents).toHaveBeenLastCalledWith(
      space,
      expect.objectContaining({ path: '/b/_index.ocnote', content: 'more' })
    )
  })
  it('stays open if saving fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { save, webdav } = getWrapper()
    webdav.putFileContents.mockRejectedValue(httpError(500))
    expect(await save()).toBe(false)
    expect(useMessages().showErrorMessage).toHaveBeenCalledTimes(1)
  })
  it('saves and lets the app load again if it never gets ready', async () => {
    const { onChange, onDone, webdav } = getWrapper()
    await onChange()
    await vi.advanceTimersByTimeAsync(16_000)
    expect(webdav.putFileContents).toHaveBeenLastCalledWith(
      space,
      expect.objectContaining({ content: 'text' })
    )
    expect(onDone).toHaveBeenCalledExactlyOnceWith({ reload: true })
  })
  it('makes room for the page of somebody else if nothing is written', () => {
    const { onPageAppeared, onDone } = getWrapper({ content: '' })
    onPageAppeared()
    expect(onDone).toHaveBeenCalledExactlyOnceWith({ reload: false })
  })
})

function getEditor({
  isEmpty,
  properties = {}
}: {
  isEmpty: boolean
  properties?: Record<string, unknown>
}) {
  const setProperty = vi.fn()
  const chain = {
    setContent: vi.fn(() => chain),
    insertContentAt: vi.fn(() => chain),
    setTextSelection: vi.fn(() => chain),
    run: vi.fn()
  }
  const editor = {
    isEmpty,
    chain: () => chain,
    getJSON: () => ({ content: ['text'] }),
    storage: { linkSuggestions: { pendingLinks: 0 } },
    state: { selection: { from: 1, to: 1 }, doc: { content: { size: 7 } } },
    view: {
      composing: false,
      dom: document.createElement('div'),
      hasFocus: () => false,
      focus: vi.fn()
    }
  }
  let text = 'text'
  const instance = {
    editor: shallowRef(editor),
    readonly: ref(false),
    properties: shallowRef(properties),
    setProperty,
    getContent: () => text
  } as unknown as TextEditorInstance
  function write(newText: string) {
    text = newText
  }
  return { chain, instance, setProperty, write }
}

function getWrapper({
  content = 'text',
  properties = {}
}: { content?: string; properties?: Record<string, unknown> } = {}) {
  let currentFolder = folder
  const mocks = defaultComponentMocks()
  const { webdav } = mocks.$clientService
  webdav.putFileContents.mockResolvedValue(index as Resource)
  let appEditor: TextEditorInstance | null = null
  const onDone = vi.fn()
  const { instance: draft, write } = getEditor({ isEmpty: !content, properties })
  let result: ReturnType<typeof useFolderDraft>
  getComposableWrapper(
    () => {
      result = useFolderDraft({
        space,
        folder: () => currentFolder,
        draft,
        getAppEditor: () => appEditor,
        onDone
      })
    },
    { mocks, provide: mocks }
  )

  function openApp({
    isEmpty = true,
    properties: appProperties = {}
  }: { isEmpty?: boolean; properties?: Record<string, unknown> } = {}) {
    const app = getEditor({ isEmpty, properties: appProperties })
    appEditor = app.instance
    return { chain: app.chain, setProperty: app.setProperty, editor: unref(app.instance.editor) }
  }
  function renameFolder(path: string) {
    currentFolder = { ...folder, path }
  }
  const { view, storage } = unref(draft.editor)
  const { dom } = view
  return { ...result, webdav, onDone, openApp, renameFolder, write, dom, storage }
}
