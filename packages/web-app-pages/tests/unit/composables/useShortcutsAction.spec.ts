import type { Resource } from '@opencloud-eu/web-client'
import { useModals } from '@opencloud-eu/web-pkg'
import { getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { type OpenPage, useOpenPage } from '../../../src/composables/useOpenPage'
import { useShortcutsAction } from '../../../src/composables/useShortcutsAction'

const note = { id: 'n', name: 'Plan.ocnote' } as Resource
const pdf = { id: 'p', name: 'Plan.pdf' } as Resource

describe('useShortcutsAction', () => {
  it.each([
    { name: 'the open page', file: note, resource: note, expected: true },
    { name: 'another file', file: note, resource: pdf, expected: false },
    { name: 'an open file without text', file: pdf, resource: pdf, expected: false },
    { name: 'a file while no page is open', file: null, resource: note, expected: false }
  ])('is in the menu of $name: $expected', ({ file, resource, expected }) => {
    const { action } = setup(file)
    expect(action.isVisible({ space: undefined, resources: [resource] })).toBe(expected)
  })
  it.each([
    { name: 'Ctrl and /', init: { key: '/', ctrlKey: true }, count: 1 },
    { name: 'Cmd and /', init: { key: '/', metaKey: true }, count: 1 },
    // that one is for the text
    { name: '/ alone', init: { key: '/' }, count: 0 }
  ])('opens $count times for $name', ({ init, count }) => {
    setup(note)
    document.dispatchEvent(new KeyboardEvent('keydown', init))
    expect(useModals().dispatchModal).toHaveBeenCalledTimes(count)
  })
  it('leaves the keys alone while no page is open', () => {
    setup(null)
    const event = new KeyboardEvent('keydown', { key: '/', ctrlKey: true, cancelable: true })
    document.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
    expect(useModals().dispatchModal).not.toHaveBeenCalled()
  })
})

let wrapper: ReturnType<typeof getComposableWrapper>
afterEach(() => wrapper.unmount())

function setup(file: Resource | null) {
  const { openPage } = useOpenPage()
  openPage.value = file && ({ file } as OpenPage)
  let result: ReturnType<typeof useShortcutsAction>
  wrapper = getComposableWrapper(() => {
    result = useShortcutsAction()
  })
  return result
}
