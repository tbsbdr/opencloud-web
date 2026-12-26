import { mock } from 'vitest-mock-extended'
import { ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useMessages } from '@opencloud-eu/web-pkg'
import { defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import PlacePicker from '../../../src/components/PlacePicker.vue'
import { useAi } from '../../../src/composables/useAi'
import { useAiSettings } from '../../../src/composables/useAiSettings'
import { usePageSuggestions } from '../../../src/composables/usePageSuggestions'
import { useMovePage } from '../../../src/composables/useMovePage'
import { usePlaces } from '../../../src/composables/usePlaces'
import type { Place } from '../../../src/helpers/places'

vi.mock('../../../src/composables/useAi')
vi.mock('../../../src/composables/useAiSettings')
vi.mock('../../../src/composables/usePageSuggestions')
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
  it('puts the suggestion of the AI service on top', async () => {
    const { wrapper, movePageTo, suggestPlace } = await getWrapper({ suggestion: places[1] })
    expect(suggestPlace).toHaveBeenCalledExactlyOnceWith(space, page, 'Text', places)
    expect(wrapper.find('.pages-choose-place').text()).toBe('Suggest a place')
    await wrapper.find('.pages-place-suggestion').trigger('click')
    expect(movePageTo).toHaveBeenCalledExactlyOnceWith(space, page, places[1])
  })
  it('tells if no place is better', async () => {
    const { wrapper } = await getWrapper({ suggestion: null })
    expect(wrapper.text()).toContain('No folder fits better')
  })
  it('still lists the folders if the service does not answer', async () => {
    const { wrapper, settings } = await getWrapper({ suggestion: new Error('offline') })
    expect(settings.showAiError).toHaveBeenCalledTimes(1)
    expect(getPlaces(wrapper)).toHaveLength(2)
  })
  it('asks nobody without a service', async () => {
    const { wrapper, suggestPlace } = await getWrapper()
    expect(suggestPlace).not.toHaveBeenCalled()
    expect(wrapper.find('.pages-choose-place').text()).toBe('Move')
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

async function getWrapper({
  isComplete = true,
  suggestion
}: {
  isComplete?: boolean
  /** undefined without an AI service */
  suggestion?: Place | null | Error
} = {}) {
  vi.mocked(useAi).mockReturnValue({
    isConfigured: ref(suggestion !== undefined)
  } as unknown as ReturnType<typeof useAi>)
  const settings = mock<ReturnType<typeof useAiSettings>>()
  vi.mocked(useAiSettings).mockReturnValue(settings)
  const suggestPlace = vi.fn(() =>
    suggestion instanceof Error ? Promise.reject(suggestion) : Promise.resolve(suggestion)
  )
  vi.mocked(usePageSuggestions).mockReturnValue(
    mock<ReturnType<typeof usePageSuggestions>>({
      canOrganize: () => true,
      readText: () => Promise.resolve('Text'),
      suggestPlace
    })
  )
  const listPlaces = vi.fn().mockResolvedValue({ places, isComplete })
  vi.mocked(usePlaces).mockReturnValue(mock<ReturnType<typeof usePlaces>>({ listPlaces }))
  const movePageTo = vi.fn().mockResolvedValue(page)
  vi.mocked(useMovePage).mockReturnValue(mock<ReturnType<typeof useMovePage>>({ movePageTo }))
  const hide = vi.fn()
  const wrapper = mount(PlacePicker, {
    props: { space, page, save: () => Promise.resolve(true) },
    global: {
      plugins: defaultPlugins(),
      stubs: {
        OcDrop: { name: 'OcDrop', template: '<div><slot /></div>', methods: { hide } }
      }
    }
  })
  wrapper.findComponent({ name: 'OcDrop' }).vm.$emit('show-drop')
  await flushPromises()
  return { wrapper, movePageTo, hide, settings, suggestPlace }
}
