import { shallowReactive, shallowRef, unref } from 'vue'
import type {
  RouteLocationNormalizedLoaded,
  RouteLocationRaw,
  RouteLocationResolved,
  Router
} from 'vue-router'
import { queryItemAsString } from '../../composables/appDefaults/useAppNavigation'

/**
 * A router for an embedded app: the app sees its own route as the current one, while the browser
 * stays on the route of the view around it. Navigations within the app only change that inner
 * route, all others (e.g. closing the app) go to the real router.
 */
export function createEmbeddedRouter(
  router: Router,
  location: RouteLocationRaw,
  { onFileChanged }: { onFileChanged?: (fileId: string) => void } = {}
) {
  const currentRoute = shallowRef(toLoaded(router.resolve(location)))

  // the matched records only lack their loaded components, which nothing reads from the route
  function toLoaded(route: RouteLocationResolved) {
    return route as unknown as RouteLocationNormalizedLoaded
  }

  function setLocation(newLocation: RouteLocationRaw) {
    currentRoute.value = toLoaded(router.resolve(newLocation))
  }

  function navigate(method: 'push' | 'replace', to: RouteLocationRaw) {
    const target = router.resolve(to, unref(currentRoute))
    if (target.name !== unref(currentRoute).name) {
      return router[method](to)
    }
    const oldFileId = queryItemAsString(unref(currentRoute).query.fileId)
    const newFileId = queryItemAsString(target.query.fileId)
    currentRoute.value = toLoaded(target)
    if (newFileId && newFileId !== oldFileId) {
      onFileChanged?.(newFileId)
    }
    return Promise.resolve()
  }

  const embeddedRouter: Router = {
    ...router,
    currentRoute,
    resolve: ((to: RouteLocationRaw, from?: RouteLocationNormalizedLoaded) =>
      router.resolve(to, from ?? unref(currentRoute))) as Router['resolve'],
    push: (to) => navigate('push', to),
    replace: (to) => navigate('replace', to)
  }

  // like the router does for `useRoute` of vue-router
  const route = shallowReactive({}) as RouteLocationNormalizedLoaded
  for (const key of Object.keys(unref(currentRoute)) as (keyof RouteLocationNormalizedLoaded)[]) {
    Object.defineProperty(route, key, { enumerable: true, get: () => unref(currentRoute)[key] })
  }

  return { router: embeddedRouter, route, setLocation }
}
