import { mock } from 'vitest-mock-extended'
import { computed, defineComponent, nextTick, ref, shallowRef, unref } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { type FileAction, useFileActions, useResourcesStore } from '@opencloud-eu/web-pkg'
import {
  defaultComponentMocks,
  defaultPlugins,
  mount,
  RouteLocation
} from '@opencloud-eu/web-test-helpers'
import FolderContents from '../../../src/components/FolderContents.vue'
import FolderDraft from '../../../src/components/FolderDraft.vue'
import PageTitle from '../../../src/components/PageTitle.vue'
import PagesView from '../../../src/components/PagesView.vue'
import { useOpenPage } from '../../../src/composables/useOpenPage'
import { useCurrentPage } from '../../../src/composables/useCurrentPage'

vi.mock('@opencloud-eu/web-pkg', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  useFileActions: vi.fn()
}))
vi.mock('../../../src/composables/useCurrentPage')
vi.mock('../../../src/composables/useAutoOrganize', () => ({
  useAutoOrganize: () => ({ leavePage: vi.fn() })
}))
vi.mock('../../../src/components/FolderDraft.vue', async () => {
  const { defineComponent } = await import('vue')
  return {
    default: defineComponent({
      name: 'FolderDraft',
      emits: ['done'],
      setup: (_, { expose }) => {
        expose({ save: saveDraft, focus: vi.fn() })
      },
      template: '<div />'
    })
  }
})

const { saveDraft } = vi.hoisted(() => ({ saveDraft: vi.fn(() => Promise.resolve(true)) }))

const confirmClose = vi.fn(() => Promise.resolve(true))
const EmbeddedApp = defineComponent({
  name: 'EmbeddedApp',
  props: { location: { type: Object, required: true }, isInline: { type: Boolean } },
  emits: ['fileChanged'],
  setup: (_, { expose }) => {
    expose({ confirmClose, topBar: null, editor: null })
  },
  template: '<div class="app" />'
})
const note = mock<Resource>({ id: 'note', name: 'note.md' })
const letter = mock<Resource>({ id: 'letter', name: 'letter.docx', permissions: 'W' })

describe('PagesView', () => {
  it('shows a text as part of the page', () => {
    const { wrapper } = getWrapper({ page: note, action: 'editor-text-editor' })
    expect(wrapper.findComponent(EmbeddedApp).props('isInline')).toBe(true)
  })
  it('names the page of a folder through the folder', () => {
    const { wrapper } = getWrapper({ page: { ...note, name: '_index.md', isFolder: false } })
    expect(wrapper.findComponent(PageTitle).props('resource')).toMatchObject({ id: 'folder' })
  })
  it('leaves the title of other formats to their app', () => {
    const { wrapper } = getWrapper({ page: letter })
    expect(wrapper.findComponent(PageTitle).exists()).toBe(false)
  })
  it('opens office files for reading', () => {
    const { wrapper } = getWrapper({ page: letter, action: 'editor-external-collabora' })
    const { isInline, location } = wrapper.findComponent(EmbeddedApp).props()
    expect(isInline).toBe(false)
    expect(location.query).toEqual({ fileId: 'x', view_mode: 'read' })
    expect(wrapper.text()).toContain('Read only')
    expect(wrapper.text()).toContain('Edit original')
  })
  it.each([
    { name: 'a page that is gone', options: { pageId: 'a' }, message: 'does not exist anymore' },
    {
      name: 'a file without app',
      options: { page: note, action: 'archiver' },
      message: 'no app that can show this file'
    }
  ])('explains $name', ({ options, message }) => {
    const { wrapper } = getWrapper(options)
    expect(wrapper.find('#files-page-message').text()).toContain(message)
  })
  it('lists the contents of a folder, also of one without page', () => {
    const index = { ...note, name: '_index.md', isFolder: false }
    for (const page of [undefined, index]) {
      const { wrapper } = getWrapper({ page })
      expect(wrapper.find('#files-page-message').exists()).toBe(false)
      expect(wrapper.findComponent(FolderContents).props('folder')).toMatchObject({ id: 'folder' })
    }
    const { wrapper } = getWrapper({ page: note })
    expect(wrapper.findComponent(FolderContents).exists()).toBe(false)
  })
  it('keeps the contents while the folder gets loaded again', async () => {
    const resources = [note]
    const { wrapper } = getWrapper({ page: { ...note, name: '_index.md', isFolder: false } })
    await wrapper.setProps({ resources })
    await wrapper.setProps({ resources: [], isLoading: true })
    expect(wrapper.findComponent(FolderContents).props('resources')).toEqual(resources)
  })
  it('lets the user write into a folder without page', async () => {
    const { wrapper } = getWrapper({ canUpload: true })
    expect(wrapper.find('#files-page-message').exists()).toBe(false)
    expect(wrapper.findComponent(PageTitle).props('resource')).toMatchObject({ id: 'folder' })
    expect(wrapper.findComponent(FolderDraft).exists()).toBe(true)

    await unref(useOpenPage().openPage).save()
    expect(saveDraft).toHaveBeenCalledTimes(1)
  })
  it('keeps the draft until the app took over', async () => {
    const { wrapper, page } = getWrapper({ canUpload: true })
    page.value = { ...note, name: '_index.ocnote', isFolder: false }
    await nextTick()
    expect(wrapper.findComponent(FolderDraft).exists()).toBe(true)
    expect(wrapper.findComponent(EmbeddedApp).attributes('style')).toContain('display: none')

    wrapper.findComponent(FolderDraft).vm.$emit('done', { reload: false })
    await nextTick()
    expect(wrapper.findComponent(FolderDraft).exists()).toBe(false)
    expect(wrapper.findComponent(EmbeddedApp).attributes('style') ?? '').not.toContain('none')
  })
  it('explains nothing while the folder loads', () => {
    const { wrapper } = getWrapper({ isLoading: true })
    expect(wrapper.find('#files-page-message').exists()).toBe(false)
  })
  it('lets the sidebar show a folder without a page', () => {
    getWrapper({ canUpload: true })
    expect(useResourcesStore().resetSelection).toHaveBeenCalledTimes(1)
  })
  it('leaves the selection to the app of a page', () => {
    getWrapper({ page: note, canUpload: true })
    expect(useResourcesStore().resetSelection).not.toHaveBeenCalled()
  })
  it('tells what is open', async () => {
    const { wrapper } = getWrapper({ page: note, action: 'editor-text-editor' })
    await nextTick()
    const { openPage } = useOpenPage()
    expect(unref(openPage).file).toEqual(note)
    expect(unref(openPage).app.confirmClose).toBe(confirmClose)

    wrapper.unmount()
    expect(unref(openPage)).toBeNull()
  })
  it('saves when it goes away without a question before', async () => {
    const { wrapper } = getWrapper({ page: note, action: 'editor-text-editor' })
    await nextTick()
    wrapper.unmount()
    expect(confirmClose).toHaveBeenCalledTimes(1)
  })
  it('follows the app to another file', () => {
    const { wrapper, mocks } = getWrapper({ page: note, action: 'editor-text-editor' })
    wrapper.findComponent(EmbeddedApp).vm.$emit('fileChanged', 'other')
    expect(mocks.$router.push).toHaveBeenCalledWith({ query: { fileId: 'f', pageId: 'other' } })
  })
})

function getWrapper({
  page,
  pageId,
  action = 'editor-text-editor',
  isLoading = false,
  canUpload = false
}: {
  page?: Resource
  pageId?: string
  action?: string
  isLoading?: boolean
  canUpload?: boolean
} = {}) {
  confirmClose.mockClear()
  saveDraft.mockClear()
  const pageRef = shallowRef(page)
  vi.mocked(useCurrentPage).mockReturnValue({
    page: pageRef,
    pageId: computed(() => unref(ref(pageId)))
  })
  vi.mocked(useFileActions).mockReturnValue(
    mock<ReturnType<typeof useFileActions>>({
      getAllOpenWithActions: () => [
        {
          ...mock<FileAction>(),
          name: action,
          route: () => ({ name: action, query: { fileId: 'x' } })
        }
      ]
    })
  )
  const mocks = defaultComponentMocks({
    currentRoute: mock<RouteLocation>({ query: { fileId: 'f' } })
  })
  const wrapper = mount(PagesView, {
    props: { resources: [], space: mock<SpaceResource>(), isLoading },
    global: {
      plugins: defaultPlugins({
        piniaOptions: {
          resourcesStore: {
            currentFolder: {
              id: 'folder',
              name: 'wiki',
              path: '/wiki',
              canUpload: () => canUpload
            } as unknown as Resource
          }
        }
      }),
      mocks,
      provide: mocks,
      stubs: { EmbeddedApp, FolderContents: true, PageDecoration: true, PageTitle: true }
    }
  })
  return { wrapper, mocks, page: pageRef }
}
