import { mock } from 'vitest-mock-extended'
import { ref, unref } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import type { NavTreeContext, NavTreeNode } from '@opencloud-eu/web-pkg'
import { getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import type { FolderMeta } from '../../../src/helpers/folderMeta'
import { useFolderMeta } from '../../../src/composables/useFolderMeta'
import { usePageReorder } from '../../../src/composables/usePageReorder'

vi.mock('../../../src/composables/useFolderMeta')

const space = mock<SpaceResource>({ id: 'space' })
const pages = ['a', 'b', 'c'].map(
  (id) => ({ id, fileId: id, name: id, path: `/${id}`, isFolder: id === 'b' }) as Resource
)

describe('usePageReorder', () => {
  it.each([
    { name: 'the upper half of a page', target: 'c', y: 10, takes: true },
    { name: 'the edge of a folder', target: 'b', y: 5, takes: true },
    { name: 'the middle of a folder', target: 'b', y: 20, takes: false },
    { name: 'the page itself', target: 'a', y: 5, takes: false }
  ])('takes a drag over $name: $takes', ({ target, y, takes }) => {
    const { takesDrag, getNode } = setup()
    expect(takesDrag(getDragEvent(y), getNode(target))).toBe(takes)
  })
  it('leaves drags from other folders to the tree', () => {
    const { takesDrag, getNode } = setup({ dragged: { id: 'x' } as Resource })
    expect(takesDrag(getDragEvent(5), getNode('b'))).toBe(false)
  })
  it('takes nothing in a folder the user can not write to', () => {
    const { takesDrag, getNode } = setup({ canUpload: false })
    expect(takesDrag(getDragEvent(5), getNode('b'))).toBe(false)
  })
  it('places a page where it got dropped', () => {
    const { getRowProps, getNode, change, announce } = setup()
    getRowProps(getNode('c')).onDrop(getDragEvent(35))
    expect(change({ order: [], pages: {} }).order).toEqual(['b', 'c', 'a'])
    expect(announce).toHaveBeenCalledWith('a moved to position 3 of 3')
  })
  it('keeps the places others gave meanwhile, also of pages that are not here', () => {
    const { getRowProps, getNode, change } = setup()
    getRowProps(getNode('c')).onDrop(getDragEvent(35))
    expect(change({ order: ['c', 'gone', 'a'], pages: {} }).order).toEqual(['c', 'a', 'gone', 'b'])
  })
  it('moves a page with Alt and the arrow keys', () => {
    const { getRowProps, getNode, change } = setup()
    getRowProps(getNode('c')).onKeydown(getKeyEvent({ altKey: true }))
    expect(change({ order: [], pages: {} }).order).toEqual(['a', 'c', 'b'])
  })
  it('leaves the arrow keys alone without Alt', () => {
    const { getRowProps, getNode, updateMeta } = setup()
    getRowProps(getNode('c')).onKeydown(getKeyEvent({ altKey: false }))
    expect(updateMeta).not.toHaveBeenCalled()
  })
  it('shows where the page goes', () => {
    const { getRowProps, getNode } = setup()
    const props = getRowProps(getNode('c'))
    props.onDragover(getDragEvent(5))
    expect(unref(props.class)).toContain('0_2px')
    expect(unref(getRowProps(getNode('b')).class)).toBe('')
  })
})

function getKeyEvent({ altKey }: { altKey: boolean }) {
  return {
    ...mock<KeyboardEvent>(),
    ...{ key: 'ArrowUp', altKey, ctrlKey: false, metaKey: false, shiftKey: false },
    target: document.createElement('a'),
    preventDefault: vi.fn()
  } as KeyboardEvent
}

function getDragEvent(clientY: number) {
  const row = mock<HTMLElement>()
  row.getBoundingClientRect.mockReturnValue({ top: 0, height: 40 } as DOMRect)
  return { clientY, currentTarget: row, preventDefault: vi.fn() } as unknown as DragEvent
}

function setup({ dragged = pages[0], canUpload = true } = {}) {
  const updateMeta = vi.fn().mockResolvedValue(undefined)
  vi.mocked(useFolderMeta).mockReturnValue(mock<ReturnType<typeof useFolderMeta>>({ updateMeta }))
  const announce = vi.fn()
  const context: NavTreeContext = {
    ...mock<NavTreeContext>(),
    dragItem: ref(dragged),
    getChildren: () => pages,
    announce
  }
  const parent = { path: '/', canUpload: () => canUpload } as unknown as Resource
  let result: ReturnType<typeof usePageReorder>
  getComposableWrapper(() => {
    result = usePageReorder(context)
  })
  return {
    ...result,
    announce,
    updateMeta,
    getRowProps: result.getRowProps as (node: NavTreeNode) => any,
    getNode: (id: string): NavTreeNode => ({
      space,
      resource: pages.find((page) => page.id === id),
      parent
    }),
    change: (meta: FolderMeta) => {
      updateMeta.mock.calls[0][2](meta)
      return meta
    }
  }
}
