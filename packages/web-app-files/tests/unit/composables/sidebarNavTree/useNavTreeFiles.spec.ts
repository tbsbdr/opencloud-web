import { Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  eventBus,
  NavTreeExtension,
  NavTreeNode,
  OcUppyFile,
  resourcesChangedEventTopic,
  useExtensionRegistry
} from '@opencloud-eu/web-pkg'
import { defaultComponentMocks, defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import { enableAutoUnmount, flushPromises, RouterLinkStub } from '@vue/test-utils'
import { mock } from 'vitest-mock-extended'
import { defineComponent, h, PropType, ref, unref } from 'vue'
import { RouteLocationNormalizedLoaded } from 'vue-router'
import NavTree from '../../../../src/components/SidebarNavTree/NavTree.vue'
import { useNavTreeReveal } from '../../../../src/composables/sidebarNavTree'
import { folder, NavTreeSync, personalSpace as space } from '../../__fixtures__/sidebarNavTree'

enableAutoUnmount(afterEach)

const note = getFile('/docs/a.ocnote')
const image = getFile('/docs/b.png')

describe('files in the sidebar folder trees', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('are neither loaded nor shown without an active extension', async () => {
    const { getNames } = await getWrapper({ isActive: false })
    expect(getNames()).toEqual(['docs', 'sub'])
  })
  it('are the ones the extension lists, below the folders', async () => {
    const { getNames } = await getWrapper()
    expect(getNames()).toEqual(['docs', 'sub', 'a.ocnote'])
  })
  it('come and go with the extension', async () => {
    const { getNames, isActive } = await getWrapper({ isActive: false })
    isActive.value = true
    await settle()
    expect(getNames()).toEqual(['docs', 'sub', 'a.ocnote'])

    isActive.value = false
    await settle()
    expect(getNames()).toEqual(['docs', 'sub'])
  })
  it('link to where the extension opens them and can be the current entry', async () => {
    const { wrapper } = await getWrapper()
    const link = wrapper.findAllComponents(RouterLinkStub).at(-1)
    expect(link.props('to')).toEqual({ name: 'note', query: { fileId: note.fileId } })
    expect(
      wrapper.findAll('[aria-current]:not([aria-current="false"])').map((item) => item.text())
    ).toEqual(['a.ocnote'])
  })
  it('can have another order and icons, known before they show up', async () => {
    let order: string[] = []
    const { getNames, wrapper } = await getWrapper({
      navTree: {
        onFolderLoaded: ({ children }) => {
          order = children.map(({ name }) => name).filter((name) => name !== image.name)
          return Promise.resolve()
        },
        sort: ({ path }, children) =>
          path === '/docs'
            ? children.toSorted((a, b) => order.indexOf(a.name) - order.indexOf(b.name))
            : children,
        getIcon: ({ resource, parent }) =>
          resource.path === note.path && parent.path === '/docs' ? '🚀' : undefined
      }
    })
    expect(getNames()).toEqual(['docs', 'a.ocnote', 'sub'])
    expect(wrapper.text()).toContain('🚀')
  })
  it('can have controls and listeners in their rows', async () => {
    const onKeydown = vi.fn()
    const { wrapper } = await getWrapper({
      navTree: {
        setupRows: ({ getChildren }) => ({
          getRowProps: (node) => ({ onKeydown: () => onKeydown(node.resource.path) }),
          actions: defineComponent({
            props: { node: { type: Object as PropType<NavTreeNode>, required: true } },
            setup: ({ node }) => {
              return () => h('button', getChildren(node.space, '/docs')?.length)
            }
          })
        })
      }
    })
    const row = wrapper.findAll('.oc-tree-item-row').at(-1)
    expect(row.find('button:not(.oc-tree-item-toggle)').text()).toBe('2')
    await row.trigger('keydown', { key: 'a' })
    expect(onKeydown).toHaveBeenCalledExactlyOnceWith(note.path)
  })
  it('get the listeners of an extension that gets active later, only while it is', async () => {
    const onKeydown = vi.fn()
    const { wrapper, isActive } = await getWrapper({
      isActive: false,
      navTree: { setupRows: () => ({ getRowProps: () => ({ onKeydown }) }) }
    })
    const row = wrapper.find('.oc-tree-item-row')
    await row.trigger('keydown', { key: 'a' })
    expect(onKeydown).not.toHaveBeenCalled()
    isActive.value = true
    await row.trigger('keydown', { key: 'a' })
    expect(onKeydown).toHaveBeenCalledTimes(1)
  })
  it.each([true, false])('leave a drag to the extension if it takes it (%s)', async (takesDrag) => {
    const { wrapper } = await getWrapper({
      navTree: { setupRows: () => ({ takesDrag: () => takesDrag }) }
    })
    const event = new Event('dragover', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'dataTransfer', { value: { types: ['Files'], items: [] } })
    wrapper.find('.oc-tree-item-row').element.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(!takesDrag)
  })
  it('get loaded again after a change', async () => {
    const { getNames, listFiles } = await getWrapper()
    const renamed = getFile('/docs/c.ocnote')
    listFiles.mockResolvedValue({ resource: mock<Resource>(), children: [renamed] })
    eventBus.publish(resourcesChangedEventTopic, {
      kind: 'renamed',
      space,
      resource: renamed,
      oldPath: note.path
    })
    await settle()
    expect(getNames()).toEqual(['docs', 'c.ocnote'])
  })
  it('get loaded once for many uploads', async () => {
    const { upload, listFiles } = await getWrapper()
    listFiles.mockClear()
    for (let i = 0; i < 20; i++) {
      upload(
        mock<OcUppyFile>({
          meta: { isFolder: false, spaceId: space.id, currentFolder: '/docs', relativeFolder: '' }
        })
      )
    }
    await settle()
    expect(listFiles).toHaveBeenCalledTimes(1)
  })
})

function getFile(path: string) {
  return { ...folder(path), isFolder: false, type: 'file', fileId: path } as Resource
}

async function settle() {
  await vi.advanceTimersByTimeAsync(1000)
  await flushPromises()
}

async function getWrapper({
  isActive: isInitiallyActive = true,
  navTree = {}
}: { isActive?: boolean; navTree?: Partial<NavTreeExtension['navTree']> } = {}) {
  const isActive = ref(isInitiallyActive)
  const extension: NavTreeExtension = {
    id: 'test.nav-tree',
    type: 'navTree',
    navTree: {
      isActive: () => unref(isActive),
      isFileListed: ({ name }) => name.endsWith('.ocnote'),
      getFileLocation: ({ resource }) => ({ name: 'note', query: { fileId: resource.fileId } }),
      isCurrent: ({ resource }) => resource.path === note.path,
      ...navTree
    }
  }
  const mocks = defaultComponentMocks({
    currentRoute: {
      name: 'files-spaces-generic',
      params: { driveAliasAndItem: 'personal/admin/docs' }
    } as unknown as RouteLocationNormalizedLoaded
  })
  const { listFiles } = mocks.$clientService.webdav
  listFiles.mockResolvedValue({
    resource: mock<Resource>(),
    children: [note, image, folder('/docs/sub')]
  })
  const Trees = defineComponent({
    setup() {
      useExtensionRegistry().registerExtensions(ref([extension]))
      useNavTreeReveal({ spaces: [space as SpaceResource] })
      return () => [h(NavTreeSync), h(NavTree, { roots: [{ space, resource: docs }] })]
    }
  })
  const docs = folder('/docs')
  const wrapper = mount(Trees, {
    global: {
      plugins: defaultPlugins({
        piniaOptions: {
          stubActions: false,
          spacesState: { currentSpace: space, spaces: [space] },
          resourcesStore: { resources: [] }
        }
      }),
      mocks,
      provide: mocks,
      stubs: { RouterLink: RouterLinkStub }
    }
  })
  await settle()
  if (!isInitiallyActive) {
    await wrapper.find('.oc-tree-item-toggle').trigger('click')
    await settle()
  }

  return {
    wrapper,
    isActive,
    listFiles,
    getNames: () => wrapper.findAll('[title]').map((item) => item.attributes('title')),
    upload(file: OcUppyFile) {
      const [, onUploadSuccess] = vi
        .mocked(mocks.$uppyService.subscribe)
        .mock.calls.find(([topic]) => topic === 'uploadSuccess')
      onUploadSuccess(file)
    }
  }
}
