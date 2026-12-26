import LayoutBare from '../../layouts/BareLayout.vue'
import LayoutPlain from '../../layouts/PlainLayout.vue'
import LayoutApplication from '../../layouts/ApplicationLayout.vue'
import { computed, unref } from 'vue'
import { Router } from 'vue-router'
import { useRouter, AuthStore, RouteLayout, WebRouteMeta } from '@opencloud-eu/web-pkg'

export interface LayoutOptions {
  authStore?: AuthStore
  router?: Router
}

export const useLayout = (options?: LayoutOptions) => {
  const router = options?.router || useRouter()

  // routes state their layout, there is none before the first one is resolved
  const layoutType = computed<RouteLayout>(() => {
    const { name, meta } = unref(router.currentRoute)
    if (!name) {
      return 'bare'
    }
    return (meta as WebRouteMeta).layout ?? 'application'
  })

  const layout = computed(() => {
    switch (unref(layoutType)) {
      case 'application':
        return LayoutApplication
      case 'plain':
        return LayoutPlain
      default:
        return LayoutBare
    }
  })

  return {
    layoutType,
    layout
  }
}
