import { mount } from '@vue/test-utils'
import { mock } from 'vitest-mock-extended'
import type { Resource } from '@opencloud-eu/web-client'
import type { SuggestionProps } from '@tiptap/suggestion'
import { defaultPlugins } from '@opencloud-eu/web-test-helpers'
import LinkSuggestionMenu from '../../../../src/editor/components/LinkSuggestionMenu.vue'
import type { LinkSuggestion } from '../../../../src/editor/types'

const items = ['Plan', 'Planning'].map((label) => ({
  id: label,
  label,
  description: 'Projects',
  getLink: vi.fn(),
  resource: mock<Resource>()
}))

describe('LinkSuggestionMenu', () => {
  it('shows the files with their folder', () => {
    const { wrapper } = getWrapper({ items })
    const texts = wrapper.findAll('li .truncate').map((item) => item.text())
    expect(texts).toEqual(['Plan', 'Projects', 'Planning', 'Projects'])
  })
  it('has another icon for what gets created', () => {
    const { wrapper } = getWrapper({ items: [items[0], { ...items[1], resource: undefined }] })
    expect(wrapper.findAll('li resource-icon-stub')).toHaveLength(1)
  })
  it('tells what to do, that it searches and that there is nothing', async () => {
    const { wrapper } = getWrapper({ query: '' })
    expect(wrapper.find('[role=status]').text()).toBe('Type the name of a file or folder')
    await wrapper.setProps({ query: 'pl', loading: true })
    expect(wrapper.find('[role=status]').exists()).toBe(false)
    await wrapper.setProps({ loading: false })
    expect(wrapper.find('[role=status]').text()).toBe('No matching files')
  })
  it('picks by click and by keyboard', async () => {
    const { wrapper, command } = getWrapper({ items })
    await wrapper.findAll('button')[1].trigger('click')
    expect(command).toHaveBeenLastCalledWith(items[1])
    expect(press(wrapper, 'Enter')).toBe(true)
    expect(command).toHaveBeenLastCalledWith(items[0])
  })
  it('starts no new line while it still searches', () => {
    const { wrapper, command } = getWrapper({ loading: true })
    expect(press(wrapper, 'Enter')).toBe(true)
    expect(press(wrapper, 'a')).toBe(false)
    expect(command).not.toHaveBeenCalled()
  })
})

function press(wrapper: ReturnType<typeof getWrapper>['wrapper'], key: string) {
  return wrapper.vm.onKeyDown(new KeyboardEvent('keydown', { key }))
}

function getWrapper(props: Partial<SuggestionProps<LinkSuggestion>>) {
  const command = vi.fn()
  const wrapper = mount(LinkSuggestionMenu, {
    props: {
      ...mock<SuggestionProps<LinkSuggestion>>(),
      items: [],
      loading: false,
      query: 'pl',
      clientRect: null,
      ...props,
      command
    },
    global: {
      plugins: defaultPlugins(),
      renderStubDefaultSlot: true,
      stubs: { OcDrop: true, ResourceIcon: true }
    }
  })
  return { wrapper, command }
}
