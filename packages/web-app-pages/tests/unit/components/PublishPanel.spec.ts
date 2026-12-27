import { mock } from 'vitest-mock-extended'
import { computed, ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import type { LinkShare, Resource } from '@opencloud-eu/web-client'
import { useMessages } from '@opencloud-eu/web-pkg'
import { defaultComponentMocks, defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import PublishPanel from '../../../src/components/PublishPanel.vue'
import { usePublishing, type WebsiteScope } from '../../../src/composables/usePublishing'

vi.mock('../../../src/composables/usePublishing')

const page = { id: 'page' } as Resource
const folder = { id: 'folder', isFolder: true } as Resource

describe('PublishPanel', () => {
  it('lets the user choose between a page and its folder, and warns about other files', () => {
    const { wrapper } = getWrapper({ targets: { page, folder }, scope: 'folder' })
    expect(wrapper.findAll('input[type=radio]')).toHaveLength(2)
    expect(wrapper.text()).toContain('Visitors can get every file in this folder')
    expect(wrapper.text()).toContain('include their comments')
    expect(wrapper.text()).toContain('Show navigation')
  })
  it('has nothing to choose for a single page', () => {
    const { wrapper } = getWrapper()
    expect(wrapper.find('input[type=radio]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Visitors can get')
    expect(wrapper.text()).not.toContain('Show navigation')
  })
  it('tells that visitors can find the comments of a page', () => {
    expect(getWrapper().wrapper.text()).not.toContain('comments')
    expect(getWrapper({ hasComments: true }).wrapper.text()).toContain('comments')
  })
  it('publishes without a password unless it is enforced', async () => {
    const { wrapper, publish } = getWrapper()
    await wrapper.find('form').trigger('submit')
    expect(publish).toHaveBeenCalledWith('')
  })
  it('needs a password if it is enforced', async () => {
    const { wrapper, publish } = getWrapper({ isPasswordEnforced: true })
    await wrapper.find('form').trigger('submit')
    expect(publish).not.toHaveBeenCalled()
    expect(wrapper.find('button[type=submit]').attributes('disabled')).toBeDefined()
  })
  it('shows what is wrong with a password next to it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { wrapper, publish } = getWrapper()
    publish.mockRejectedValue({
      response: { status: 400, data: { error: { message: 'banned password' } } }
    })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.findComponent({ name: 'OcTextInput' }).props('errorMessage')).toBe(
      'banned password'
    )
    expect(useMessages().showErrorMessage).not.toHaveBeenCalled()
  })
  it('does not offer to publish as long as it is unknown whether it is already', async () => {
    const { wrapper, reload } = getWrapper({ state: 'failed' })
    expect(wrapper.find('form').exists()).toBe(false)
    await wrapper.find('button').trigger('click')
    expect(reload).toHaveBeenCalled()
  })
  it('warns if the link can do more than a website needs', () => {
    const { wrapper } = getWrapper({ link: mock<LinkShare>({ type: 'edit' as any }) })
    expect(wrapper.text()).toContain('allows more than reading')
  })
  it('shows the address once it is published', async () => {
    const { wrapper, unpublish } = getWrapper({ link: mock<LinkShare>({ hasPassword: true }) })
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.text()).toContain('Published with a password')
    expect(wrapper.find('a').attributes('href')).toBe('https://cloud.test/website')
    const button = wrapper.findAll('button').find((b) => b.text() === 'Unpublish')
    await button.trigger('click')
    expect(unpublish).toHaveBeenCalled()
  })
})

function getWrapper({
  targets = { page },
  scope = 'page',
  link = undefined,
  state = 'ready',
  isPasswordEnforced = false,
  hasComments = false
}: {
  targets?: Partial<Record<WebsiteScope, Resource>>
  scope?: WebsiteScope
  link?: LinkShare
  state?: 'ready' | 'failed'
  isPasswordEnforced?: boolean
  hasComments?: boolean
} = {}) {
  const publish = vi.fn(() => Promise.resolve())
  const unpublish = vi.fn()
  const reload = vi.fn()
  vi.mocked(usePublishing).mockReturnValue({
    targets: computed(() => targets),
    scope: ref(scope),
    link: computed(() => link),
    state: ref(state),
    reload,
    url: computed(() => 'https://cloud.test/website'),
    showNavigation: ref(true),
    showUpdated: ref(true),
    hasComments: computed(() => hasComments),
    publish,
    unpublish
  } as unknown as ReturnType<typeof usePublishing>)
  const mocks = defaultComponentMocks()
  mocks.$passwordPolicyService.getPolicy.mockReturnValue({
    rules: [],
    check: (password: string) => !!password
  } as any)
  const wrapper = mount(PublishPanel, {
    global: {
      plugins: defaultPlugins({
        designSystem: true,
        piniaOptions: {
          capabilityState: {
            capabilities: {
              files_sharing: {
                public: { password: { enforced_for: { read_only: isPasswordEnforced } } }
              }
            }
          } as any
        }
      }),
      mocks,
      provide: { ...mocks, space: ref({ id: 's' }) }
    }
  })
  return { wrapper, publish, unpublish, reload }
}
