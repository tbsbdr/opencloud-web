import { ref, unref } from 'vue'
import { mock } from 'vitest-mock-extended'
import { flushPromises } from '@vue/test-utils'
import {
  defaultComponentMocks,
  defaultPlugins,
  mount,
  RouteLocation,
  RouterLinkStub
} from '@opencloud-eu/web-test-helpers'
import WebsiteView from '../../../../src/components/website/WebsiteView.vue'
import { useWebsite, Website, WebsitePage } from '../../../../src/composables/useWebsite'
import { WebsiteEntry } from '../../../../src/helpers/website'

vi.mock('../../../../src/composables/useWebsite')

const page: WebsitePage = {
  path: '/b/c.md',
  name: 'c',
  content: '',
  contentType: 'markdown',
  modified: 'Fri, 02 Jan 2026 10:00:00 GMT'
}
const entry = (path: string, isFolder = false) =>
  ({
    path,
    name: path.split('/').pop(),
    extension: isFolder ? '' : 'md',
    fileId: path,
    isFolder,
    modified: ''
  }) satisfies WebsiteEntry

describe('WebsiteView', () => {
  it('shows the page and the way to it in the navigation', async () => {
    const { wrapper } = await getWrapper()
    expect(wrapper.find('h1').text()).toBe('c')
    expect(wrapper.find('header').text()).toBe('Handbook')
    expect(wrapper.text()).toContain('Updated')
    expect(wrapper.findAll('nav a').map((link) => link.text())).toEqual(['Overview', 'b', 'c'])
    expect(wrapper.find('nav [aria-current=page]').text()).toBe('c')
  })
  it('names the start page like the website', async () => {
    const { wrapper } = await getWrapper({ page: { ...page, name: '' } })
    expect(wrapper.find('h1').text()).toBe('Handbook')
  })
  it('leaves out what the link says', async () => {
    const { wrapper } = await getWrapper({ query: { nav: '0', updated: '0' } })
    expect(wrapper.find('nav').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Updated')
  })
  it('has no navigation for a single page', async () => {
    const { wrapper } = await getWrapper({ hasNavigation: false })
    expect(wrapper.find('nav').exists()).toBe(false)
  })
  it('asks for the password', async () => {
    const { wrapper, website } = await getWrapper({ state: 'locked', isPasswordWrong: true })
    expect(wrapper.find('nav').exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'OcTextInput' }).props('errorMessage')).toBe(
      'Incorrect password'
    )
    await wrapper.find('input').setValue('secret')
    await wrapper.find('form').trigger('submit')
    expect(website.unlock).toHaveBeenCalledWith('secret')
  })
  it('tells when a page could not be loaded', async () => {
    const { wrapper } = await getWrapper({ state: 'failed' })
    expect(wrapper.find('[role=alert]').text()).toBe('Page could not be loaded')
  })
})

async function getWrapper({
  query = {},
  page: shownPage = page,
  state = 'ready',
  hasNavigation = true,
  isPasswordWrong = false
}: {
  query?: Record<string, string>
  page?: WebsitePage
  state?: 'ready' | 'locked' | 'failed'
  hasNavigation?: boolean
  isPasswordWrong?: boolean
} = {}) {
  const website = {
    state: ref(state),
    page: ref(shownPage),
    hasNavigation: ref(hasNavigation),
    isPasswordWrong: ref(isPasswordWrong),
    loadFolder: vi.fn((folder: string) =>
      Promise.resolve({
        pages: folder === '/' ? [entry('/b', true)] : [entry('/b/c.md')],
        meta: { order: [], pages: {} }
      })
    ),
    unlock: vi.fn()
  } as unknown as Website
  vi.mocked(useWebsite).mockReturnValue(website)
  const mocks = defaultComponentMocks({
    currentRoute: mock<RouteLocation>({
      params: { token: 'token', item: ['b', 'c.md'] },
      query: { title: 'Handbook', ...query }
    })
  })
  const wrapper = mount(WebsiteView, {
    global: {
      plugins: [...defaultPlugins()],
      mocks,
      provide: mocks,
      stubs: { TextEditorViewer: true, RouterLink: RouterLinkStub }
    }
  })
  await flushPromises()
  return { wrapper, website: unref(website) }
}
