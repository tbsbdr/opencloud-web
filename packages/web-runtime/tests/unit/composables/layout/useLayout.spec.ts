import { ref, unref } from 'vue'
import { RouteMeta, Router } from 'vue-router'
import { useLayout } from '../../../../src/composables/layout/useLayout'
import { router as runtimeRouter } from '../../../../src/router'

function getLayoutType(currentRoute: { name?: string; meta: RouteMeta }) {
  const router = { currentRoute: ref(currentRoute) } as unknown as Router
  return unref(useLayout({ router }).layoutType)
}

describe('useLayout', () => {
  it.each(['bare', 'plain', 'application'] as const)('uses the %s layout of a route', (layout) => {
    expect(getLayoutType({ name: 'some-route', meta: { layout } })).toEqual(layout)
  })

  it('uses the application layout for a route that states none', () => {
    expect(getLayoutType({ name: 'some-route', meta: {} })).toEqual('application')
  })

  it('falls back to the bare layout before a route is resolved', () => {
    expect(getLayoutType({ meta: {} })).toEqual('bare')
  })

  it.each([
    ['/login', 'bare'],
    ['/web-oidc-callback', 'bare'],
    ['/logout', 'plain'],
    ['/s/token', 'plain'],
    ['/g/token', 'plain'],
    ['/g/renew/id', 'plain'],
    ['/access-denied', 'plain'],
    ['/account/information', 'application'],
    ['/f/id', 'application']
  ])('shows %s in the %s layout', (path, expected) => {
    const { name, meta } = runtimeRouter.resolve(path)
    expect(getLayoutType({ name: name as string, meta })).toEqual(expected)
  })
})
