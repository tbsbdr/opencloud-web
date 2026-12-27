import { mock } from 'vitest-mock-extended'
import { flushPromises } from '@vue/test-utils'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useMessages } from '@opencloud-eu/web-pkg'
import { defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import PlacePicker from '../../../src/components/PlacePicker.vue'
import { useMovePage } from '../../../src/composables/useMovePage'
import { usePlaces } from '../../../src/composables/usePlaces'
import type { Place } from '../../../src/helpers/places'

vi.mock('../../../src/composables/useMovePage')
vi.mock('../../../src/composables/usePlaces')

const space = { id: 's' } as SpaceResource
const page = { fileId: 'p', name: 'Atlas.ocnote', path: '/Atlas.ocnote' } as Resource
const places = ['/', '/Projekte', '/Rezepte'].map((path): Place => ({
  space,
  spaceName: 'Team',
  folder: { path } as Resource,
  pages: [],
  isShared: path === '/Projekte'
}))

describe('PlacePicker', () => {
  it('lists all folders but the one the page is in', async () => {
    const { wrapper } = await getWrapper()
    expect(getPlaces(wrapper)).toEqual(['Projekte Team', 'Rezepte Team'])
    expect(wrapper.find('.pages-places-incomplete').exists()).toBe(false)
  })
  it('marks the folders others can see', async () => {
    const { wrapper } = await getWrapper()
    const isMarked = wrapper.findAll('.pages-place').map((place) => place.find('.oc-icon').exists())
    expect(isMarked).toEqual([true, false])
  })
  it('moves the page with one click on a folder found by search', async () => {
    const { wrapper, movePageTo, hide } = await getWrapper()
    await wrapper.find('input').setValue('rez')
    expect(getPlaces(wrapper)).toEqual(['Rezepte Team'])
    await wrapper.find('.pages-place').trigger('click')
    await flushPromises()
    expect(movePageTo).toHaveBeenCalledExactlyOnceWith(space, page, places[2])
    expect(hide).toHaveBeenCalledTimes(1)
  })
  it('tells if it does not show all folders', async () => {
    const { wrapper } = await getWrapper({ isComplete: false })
    expect(wrapper.find('.pages-places-incomplete').exists()).toBe(true)
  })
  it('stays open and tells if the page could not be moved', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { wrapper, movePageTo, hide } = await getWrapper()
    movePageTo.mockRejectedValue(new Error())
    await wrapper.find('.pages-place').trigger('click')
    await flushPromises()
    expect(useMessages().showErrorMessage).toHaveBeenCalledTimes(1)
    expect(hide).not.toHaveBeenCalled()
  })
})

function getPlaces(wrapper: Awaited<ReturnType<typeof getWrapper>>['wrapper']) {
  return wrapper.findAll('.pages-place').map((place) => place.text())
}

async function getWrapper({ isComplete = true }: { isComplete?: boolean } = {}) {
  const listPlaces = vi.fn().mockResolvedValue({ places, isComplete })
  vi.mocked(usePlaces).mockReturnValue(mock<ReturnType<typeof usePlaces>>({ listPlaces }))
  const movePageTo = vi.fn().mockResolvedValue(page)
  vi.mocked(useMovePage).mockReturnValue(mock<ReturnType<typeof useMovePage>>({ movePageTo }))
  const hide = vi.fn()
  const wrapper = mount(PlacePicker, {
    props: { space, page },
    global: {
      plugins: defaultPlugins(),
      stubs: {
        OcDrop: { name: 'OcDrop', template: '<div><slot /></div>', methods: { hide } }
      }
    }
  })
  wrapper.findComponent({ name: 'OcDrop' }).vm.$emit('show-drop')
  await flushPromises()
  return { wrapper, movePageTo, hide }
}
