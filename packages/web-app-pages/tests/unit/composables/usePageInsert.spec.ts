import { ref, unref } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import type { NavTreeNode } from '@opencloud-eu/web-pkg'
import { getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { usePageInsert } from '../../../src/composables/usePageInsert'

const space = { id: 'space' } as SpaceResource
const root = { id: 'root', path: '/', canUpload: () => true } as unknown as Resource
const folder = { id: 'f', path: '/f', isFolder: true, canUpload: () => true } as unknown as Resource
const note = { id: 'n', path: '/n.ocnote' } as Resource
const child = { id: 'c', path: '/f/c.ocnote' } as Resource

describe('usePageInsert', () => {
  it('offers a place after the row at its lower edge', () => {
    const { move, getPlace } = setup()
    move(note, 35)
    expect(getPlace(note)).toEqual({ target: note, position: 'after', siblings: [folder, note] })
    move(note, 20)
    expect(getPlace(note)).toBeNull()
  })
  it('offers the first place in an expanded folder', () => {
    const { move, getPlace } = setup({ expanded: true })
    move(folder, 35)
    expect(getPlace(folder)).toEqual({ target: child, position: 'before', siblings: [child] })
  })
  it('stays while the mouse is on the button, which reaches into the next row', () => {
    const { move, getPlace } = setup()
    move(folder, 35)
    move(note, 5)
    expect(getPlace(folder)).not.toBeNull()
    move(note, 20)
    expect(getPlace(folder)).toBeNull()
  })
  it.each([
    { name: 'while something gets dragged', options: { dragged: note } },
    { name: 'in a read-only folder', options: { canUpload: false } }
  ])('offers nothing $name', ({ options }) => {
    const { move, getPlace } = setup(options)
    move(note, 35)
    expect(getPlace(note)).toBeNull()
  })
})

function setup({
  expanded = false,
  dragged,
  canUpload = true
}: { expanded?: boolean; dragged?: Resource; canUpload?: boolean } = {}) {
  let result: ReturnType<typeof usePageInsert>
  getComposableWrapper(() => {
    result = usePageInsert({
      dragItem: ref(dragged),
      isExpanded: ({ resource }) => expanded && resource.id === 'f',
      getChildren: (_space, path) => (path === '/' ? [folder, note] : [child])
    })
  })
  const parent = { ...root, canUpload: () => canUpload } as unknown as Resource
  const getNode = (resource: Resource): NavTreeNode => ({ space, resource, parent })
  return {
    getPlace: (resource: Resource) => unref(result.useShownPlace(() => getNode(resource))),
    move: (resource: Resource, clientY: number) => {
      const row = { getBoundingClientRect: () => ({ top: 0, height: 40 }) }
      const event = { clientY, currentTarget: row } as unknown as MouseEvent
      result.getRowProps(getNode(resource)).onMousemove(event)
    }
  }
}
