import { createMemoryHistory, createRouter, type RouteLocationRaw, useRoute } from 'vue-router'
import { defineComponent, unref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import EmbeddedApp from '../../../../src/components/AppTemplates/EmbeddedApp.vue'
import { useEmbeddedAppContext } from '../../../../src/components/AppTemplates/embeddedAppContext'
import { useRouter } from '../../../../src/composables'

describe('EmbeddedApp', () => {
  it('shows the app of the route while the browser stays on the view', async () => {
    const { wrapper, router } = await getWrapper()
    expect(wrapper.find('.app').text()).toBe('a')
    expect(unref(router.currentRoute).name).toBe('view')
  })
  it('loads apps on demand', async () => {
    const { wrapper } = await getWrapper({ location: { name: 'lazy', query: { fileId: 'a' } } })
    expect(wrapper.find('.app').text()).toBe('a')
  })
  it('follows the view to another file', async () => {
    const { wrapper } = await getWrapper()
    await wrapper.setProps({ location: getLocation('b') })
    expect(wrapper.find('.app').text()).toBe('b')
    expect(wrapper.emitted('fileChanged')).toBeUndefined()
  })
  it('tells the view when the app moves on to another file', async () => {
    const { wrapper } = await getWrapper()
    await wrapper.find('.next').trigger('click')
    expect(wrapper.find('.app').text()).toBe('next')
    expect(wrapper.emitted('fileChanged')).toEqual([['next']])
  })
  describe('confirmClose', () => {
    it('allows closing an app that has nothing to save', async () => {
      const { wrapper } = await getWrapper()
      expect(await wrapper.vm.confirmClose()).toBe(true)
    })
    it('waits for the same save when called again', async () => {
      let finishSave: (saved: boolean) => void
      const save = vi.fn(() => new Promise<boolean>((resolve) => (finishSave = resolve)))
      const { wrapper } = await getWrapper({ confirmClose: save })

      const results = Promise.all([wrapper.vm.confirmClose(), wrapper.vm.confirmClose()])
      finishSave(false)
      expect(await results).toEqual([false, false])
      expect(save).toHaveBeenCalledTimes(1)
    })
  })
})

function getLocation(fileId: string): RouteLocationRaw {
  return { name: 'app', query: { fileId } }
}

async function getWrapper({
  location = getLocation('a'),
  confirmClose = null
}: { location?: RouteLocationRaw; confirmClose?: () => Promise<boolean> } = {}) {
  const app = defineComponent({
    setup() {
      const router = useRouter()
      const context = useEmbeddedAppContext()
      context.confirmClose.value = confirmClose
      return {
        route: useRoute(),
        openNext: () => router.replace(getLocation('next'))
      }
    },
    template:
      '<div class="app">{{ route.query.fileId }}</div><button class="next" @click="openNext" />'
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/view', name: 'view', component: { template: '<div />' } },
      { path: '/app', name: 'app', component: app },
      { path: '/lazy', name: 'lazy', component: () => Promise.resolve(app) }
    ]
  })
  await router.push('/view')
  const wrapper = mount(EmbeddedApp, {
    props: { location },
    global: { plugins: [...defaultPlugins(), router], provide: { $router: router } }
  })
  await flushPromises()
  return { wrapper, router }
}
