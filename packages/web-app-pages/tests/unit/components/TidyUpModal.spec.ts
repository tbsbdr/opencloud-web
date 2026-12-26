import { flushPromises } from '@vue/test-utils'
import { mock } from 'vitest-mock-extended'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import type { Modal } from '@opencloud-eu/web-pkg'
import { defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import TidyUpModal from '../../../src/components/TidyUpModal.vue'
import { useAiSettings } from '../../../src/composables/useAiSettings'
import { useTidyUp } from '../../../src/composables/useTidyUp'
import { type TidyUpPlan, useTidyUpPlan } from '../../../src/composables/useTidyUpPlan'
import type { TidyUpChange } from '../../../src/helpers/tidyUp'

vi.mock('../../../src/composables/useAiSettings')
vi.mock('../../../src/composables/useTidyUp')
vi.mock('../../../src/composables/useTidyUpPlan')

const space = { id: 's' } as SpaceResource
const changes: TidyUpChange[] = [
  {
    resource: { id: 'a', name: 'Untitled.ocnote' } as Resource,
    name: 'Atlas.ocnote',
    folder: null,
    becomesShared: false,
    folderPath: '/w/Trips/2027'
  },
  {
    resource: { id: 'b', name: 'b.pdf' } as Resource,
    name: 'b.pdf',
    folder: {} as Resource,
    becomesShared: false,
    folderPath: '/w'
  }
]

describe('TidyUpModal', () => {
  it('shows the changes by folder', async () => {
    const { wrapper } = await getWrapper()
    expect(wrapper.findAll('h3').map((heading) => heading.text())).toEqual([
      expect.stringMatching(/^Trips › 2027\s*New$/),
      'Here'
    ])
    expect(wrapper.text()).toContain('Untitled.ocnote → Atlas.ocnote')
    expect(wrapper.emitted('update:confirmDisabled')).toEqual([[false]])
  })
  it('applies only what is checked', async () => {
    const { wrapper, applyChanges } = await getWrapper()
    const [first, second] = wrapper.findAll('input[type=checkbox]')
    await first.setValue(false)
    await wrapper.vm.onConfirm()
    expect(applyChanges).toHaveBeenCalledExactlyOnceWith(space, [changes[1]])
    await second.setValue(false)
    expect(wrapper.emitted('update:confirmDisabled').at(-1)).toEqual([true])
  })
  it('leaves it to the user what others get to see', async () => {
    const shared = { ...changes[1], becomesShared: true }
    const { wrapper, applyChanges } = await getWrapper({ plan: { changes: [changes[0], shared] } })
    expect(wrapper.findAll('.tidy-up-shared')).toHaveLength(1)
    await wrapper.vm.onConfirm()
    expect(applyChanges).toHaveBeenCalledExactlyOnceWith(space, [changes[0]])
  })
  it.each([
    { plan: { changes: [], checkedCount: 3 }, text: 'Everything is where it belongs' },
    { plan: { changes: [], checkedCount: 0 }, text: 'There are no documents' },
    { plan: { checkedCount: 100, totalCount: 120 }, text: 'Only the first 100 of 120 files' },
    { plan: { isComplete: false }, text: 'There are too many folders' }
  ])('tells: $text', async ({ plan, text }) => {
    expect((await getWrapper({ plan })).wrapper.text()).toContain(text)
  })
  it('closes if the service does not answer', async () => {
    const { wrapper, showAiError } = await getWrapper({ error: new Error('offline') })
    expect(showAiError).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('cancel')).toHaveLength(1)
  })
  it('stops when it gets closed', async () => {
    const { wrapper, createPlan } = await getWrapper()
    const { signal } = createPlan.mock.calls[0][2]
    expect(signal.aborted).toBe(false)
    wrapper.unmount()
    expect(signal.aborted).toBe(true)
  })
})

async function getWrapper({ plan, error }: { plan?: Partial<TidyUpPlan>; error?: Error } = {}) {
  const createPlan = vi.fn<ReturnType<typeof useTidyUpPlan>['createPlan']>(() =>
    error
      ? Promise.reject(error)
      : Promise.resolve({ changes, checkedCount: 2, totalCount: 2, isComplete: true, ...plan })
  )
  vi.mocked(useTidyUpPlan).mockReturnValue({ createPlan })
  const applyChanges = vi.fn().mockResolvedValue(undefined)
  vi.mocked(useTidyUp).mockReturnValue({ applyChanges })
  const showAiError = vi.fn()
  vi.mocked(useAiSettings).mockReturnValue(mock<ReturnType<typeof useAiSettings>>({ showAiError }))
  const wrapper = mount(TidyUpModal, {
    props: { modal: {} as Modal, space, path: '/w' },
    global: { plugins: defaultPlugins() }
  })
  await flushPromises()
  return { wrapper, applyChanges, createPlan, showAiError }
}
