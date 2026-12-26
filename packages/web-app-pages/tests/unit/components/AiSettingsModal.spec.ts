import { ref, unref } from 'vue'
import type { Modal } from '@opencloud-eu/web-pkg'
import { defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import AiSettingsModal from '../../../src/components/AiSettingsModal.vue'
import { type AiSettings, useAi } from '../../../src/composables/useAi'
import { addNewPage, getNewPages } from '../../../src/helpers/newPages'

vi.mock('../../../src/composables/useAi')

describe('AiSettingsModal', () => {
  it('stores what the user entered', async () => {
    const { wrapper, settings } = getWrapper()
    const [url, model, key] = wrapper.findAll('input')
    await wrapper.find('[role=switch]').trigger('click')
    await url.setValue(' https://ai.example/v1 ')
    await model.setValue('m')
    await key.setValue('test-key')
    expect(unref(settings).url).toBe('')
    await wrapper.vm.onConfirm()
    expect(unref(settings)).toEqual({
      url: 'https://ai.example/v1',
      model: 'm',
      key: 'test-key',
      autoOrganize: true
    })
  })
  it('does not touch older pages when the switch goes on', async () => {
    const { wrapper } = getWrapper()
    addNewPage('1', { fileId: 'a', spaceId: 's', needsPlace: true })
    await wrapper.vm.onConfirm()
    expect(getNewPages('1')).toHaveLength(1)
    await wrapper.find('[role=switch]').trigger('click')
    await wrapper.vm.onConfirm()
    expect(getNewPages('1')).toEqual([])
  })
  it('refuses what is no web address', async () => {
    const { wrapper } = getWrapper()
    const url = wrapper.find('input')
    await url.setValue('javascript:alert(1)')
    expect(wrapper.emitted('update:confirmDisabled')).toEqual([[true]])
    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('confirm')).toBeUndefined()
    await url.setValue('http://localhost:11434/v1')
    expect(wrapper.emitted('update:confirmDisabled').at(-1)).toEqual([false])
  })
})

function getWrapper() {
  const settings = ref<AiSettings>({ url: '', model: '', key: '', autoOrganize: false })
  vi.mocked(useAi).mockReturnValue({ settings } as unknown as ReturnType<typeof useAi>)
  const wrapper = mount(AiSettingsModal, {
    props: { modal: {} as Modal },
    global: { plugins: defaultPlugins() }
  })
  return { wrapper, settings }
}
