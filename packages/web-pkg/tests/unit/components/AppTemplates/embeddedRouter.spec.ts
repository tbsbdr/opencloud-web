import { createMemoryHistory, createRouter } from 'vue-router'
import { unref } from 'vue'
import { createEmbeddedRouter } from '../../../../src/components/AppTemplates/embeddedRouter'

const component = { template: '<div />' }

async function getRouters(onFileChanged = vi.fn()) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/files/:driveAliasAndItem(.*)?', name: 'files-spaces-generic', component },
      { path: '/preview/:driveAliasAndItem(.*)?', name: 'preview', component }
    ]
  })
  await router.push('/files/personal/admin/Pics')
  const location = {
    name: 'preview',
    params: { driveAliasAndItem: 'personal/admin/Pics/a.png' },
    query: { fileId: 'a' }
  }
  return { router, onFileChanged, ...createEmbeddedRouter(router, location, { onFileChanged }) }
}

describe('createEmbeddedRouter', () => {
  it('gives the app its own route while the browser stays on the route of the host', async () => {
    const { router: embedded, route } = await getRouters()
    expect(unref(embedded.currentRoute).name).toBe('preview')
    expect(route.query.fileId).toBe('a')
  })
  it('keeps changes of the own route inside and tells about another file', async () => {
    const host = await getRouters()
    await host.router.replace({
      params: { driveAliasAndItem: 'personal/admin/Pics/b.png' },
      query: { fileId: 'b' }
    })
    expect(host.route.params.driveAliasAndItem).toBe('personal/admin/Pics/b.png')
    expect(host.onFileChanged).toHaveBeenCalledExactlyOnceWith('b')
  })
  it('does not tell about a change of other query items', async () => {
    const { router: embedded, route, onFileChanged } = await getRouters()
    await embedded.replace({ query: { fileId: 'a', view_mode: 'read' } })
    expect(route.query.view_mode).toBe('read')
    expect(onFileChanged).not.toHaveBeenCalled()
  })
  it('leaves other routes to the real router, e.g. to close the app', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/files', name: 'files-spaces-generic', component },
        { path: '/preview', name: 'preview', component }
      ]
    })
    const { router: embedded, route } = createEmbeddedRouter(router, { name: 'preview' })
    await embedded.push({ name: 'files-spaces-generic' })
    expect(unref(router.currentRoute).name).toBe('files-spaces-generic')
    expect(route.name).toBe('preview')
  })
})
