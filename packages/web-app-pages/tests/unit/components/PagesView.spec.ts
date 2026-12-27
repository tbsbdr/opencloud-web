import { mock } from 'vitest-mock-extended'
import { computed, defineComponent, nextTick, ref, shallowRef, unref } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { type FileAction, useFileActions } from '@opencloud-eu/web-pkg'
import {
  defaultComponentMocks,
  defaultPlugins,
  mount,
  RouteLocation
} from '@opencloud-eu/web-test-helpers'
import PageTitle from '../../../src/components/PageTitle.vue'
import PagesView from '../../../src/components/PagesView.vue'
import { useOpenPage } from '../../../src/composables/useOpenPage'
import { useCurrentPage } from '../../../src/composables/useCurrentPage'

vi.mock('@opencloud-eu/web-pkg', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  useFileActions: vi.fn()
}))
vi.mock('../../../src/composables/useCurrentPage')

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
const letter = mock<Resource>({ id: 'letter', name: 'letter.docx' })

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
  })
  it.each([
    { name: 'a folder without page', options: {}, message: 'has no page of its own' },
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
  it('explains nothing while the folder loads', () => {
    const { wrapper } = getWrapper({ isLoading: true })
    expect(wrapper.find('#files-page-message').exists()).toBe(false)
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
  isLoading = false
}: { page?: Resource; pageId?: string; action?: string; isLoading?: boolean } = {}) {
  confirmClose.mockClear()
  vi.mocked(useCurrentPage).mockReturnValue({
    page: shallowRef(page),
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
            currentFolder: { id: 'folder', name: 'wiki', path: '/wiki' } as Resource
          }
        }
      }),
      mocks,
      provide: mocks,
      stubs: { EmbeddedApp, PageTitle: true }
    }
  })
  return { wrapper, mocks }
}
