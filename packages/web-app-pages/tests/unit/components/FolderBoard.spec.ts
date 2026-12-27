import { mock } from 'vitest-mock-extended'
import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { HttpError, type Resource, type SpaceResource } from '@opencloud-eu/web-client'
import { getVaultClaim, useMessages, type VaultClaim } from '@opencloud-eu/web-pkg'
import { defaultComponentMocks, defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import FolderBoard from '../../../src/components/FolderBoard.vue'
import MoveCardMenu from '../../../src/components/MoveCardMenu.vue'
import { usePageFiles } from '../../../src/composables/usePageFiles'

vi.mock('@opencloud-eu/web-pkg', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  getVaultClaim: vi.fn()
}))
vi.mock('../../../src/composables/usePageFiles')

const space = mock<SpaceResource>({ id: 'space' })

function getItem(path: string, { isFolder = false, canWrite = true } = {}) {
  const name = path.split('/').pop()
  return {
    id: path,
    fileId: path,
    name,
    path,
    isFolder,
    extension: name.split('.').pop(),
    canUpload: () => canWrite,
    canBeDeleted: () => canWrite
  } as unknown as Resource
}
const wiki = getItem('/wiki', { isFolder: true })
const todo = getItem('/wiki/a.md')
const done = getItem('/wiki/Done', { isFolder: true })

enableAutoUnmount(afterEach)

describe('FolderBoard', () => {
  beforeEach(() => {
    vi.mocked(getVaultClaim).mockReset()
  })

  it('has a column for the folder and each subfolder', () => {
    const { wrapper } = getWrapper()
    const titles = wrapper.findAll('h3').map((title) => title.text())
    expect(titles).toEqual(['In this folder 1', 'Done 0'])
  })
  it('moves a card that gets dropped onto another column', async () => {
    const { wrapper, movePage } = getWrapper()
    const [first, second] = wrapper.findAll('.pages-board-column')
    await wrapper.find('li[draggable]').trigger('dragstart', { dataTransfer: {} })
    await first.trigger('drop')
    expect(movePage).not.toHaveBeenCalled()
    await second.trigger('drop')
    expect(movePage).toHaveBeenCalledWith(space, todo, done)
  })
  it('moves a card without dragging', async () => {
    const { wrapper, movePage } = getWrapper()
    const menu = wrapper.findComponent(MoveCardMenu)
    expect(menu.props('targets')).toEqual([{ folder: done, title: 'Done' }])
    menu.vm.$emit('move', done)
    await flushPromises()
    expect(movePage).toHaveBeenCalledWith(space, todo, done)
  })
  it('takes the focus along to the other column', async () => {
    const { wrapper } = getWrapper()
    wrapper.findComponent(MoveCardMenu).vm.$emit('move', done)
    await flushPromises()
    expect(document.activeElement).toBe(wrapper.findAll('.pages-board-column')[1].element)
  })
  it('does not offer to move what the user may not move', () => {
    const { wrapper } = getWrapper([getItem('/wiki/a.md', { canWrite: false }), done])
    expect(wrapper.find('li').attributes('draggable')).toBe('false')
    expect(wrapper.findComponent(MoveCardMenu).exists()).toBe(false)
  })
  it('leaves out vaults, a card would not get encrypted', () => {
    vi.mocked(getVaultClaim).mockImplementation((_registry, _space, path) =>
      path === done.path ? ({ vaultRoot: path } as VaultClaim) : null
    )
    const { wrapper } = getWrapper()
    expect(wrapper.findAll('h3').length).toBe(1)
  })
  it('explains when there is a file with that name already', async () => {
    const { wrapper, movePage } = getWrapper()
    movePage.mockRejectedValue(new HttpError('', { status: 412 } as Response, 412))
    wrapper.findComponent(MoveCardMenu).vm.$emit('move', done)
    await flushPromises()
    const [message] = vi.mocked(useMessages().showErrorMessage).mock.lastCall
    expect(message.desc).toBe('"a.md" already exists in "Done"')
  })
  it('tells when a card could not be moved', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { wrapper, movePage } = getWrapper()
    movePage.mockRejectedValue(new Error())
    wrapper.findComponent(MoveCardMenu).vm.$emit('move', done)
    await flushPromises()
    expect(useMessages().showErrorMessage).toHaveBeenCalledTimes(1)
  })
})

function getWrapper(items = [todo, done]) {
  const movePage = vi
    .fn<ReturnType<typeof usePageFiles>['movePage']>()
    .mockResolvedValue(mock<Resource>())
  vi.mocked(usePageFiles).mockReturnValue({
    ...mock<ReturnType<typeof usePageFiles>>(),
    movePage
  })
  const mocks = defaultComponentMocks()
  mocks.$clientService.webdav.listFiles.mockResolvedValue({ resource: done, children: [] })
  const wrapper = mount(FolderBoard, {
    props: { space, folder: wiki, items, meta: { order: [], pages: {} } },
    attachTo: document.body,
    global: {
      plugins: defaultPlugins(),
      mocks,
      provide: mocks,
      stubs: { PageLink: true, MoveCardMenu: true }
    }
  })
  return { wrapper, movePage }
}
