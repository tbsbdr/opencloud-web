<template>
  <component :is="appComponent" v-if="appComponent" />
</template>

<script setup lang="ts">
import {
  type Component,
  defineAsyncComponent,
  markRaw,
  provide,
  shallowRef,
  unref,
  watch
} from 'vue'
import { onBeforeRouteUpdate, type RouteLocationRaw, routeLocationKey, routerKey } from 'vue-router'
import { queryItemAsString, useRouter } from '../../composables'
import { type EmbeddedAppContext, embeddedAppContextKey } from './embeddedAppContext'
import { createEmbeddedRouter } from './embeddedRouter'
import AppLoadingSpinner from '../AppLoadingSpinner.vue'

/**
 * Shows a file in the app that registered for it, inside of the current view instead of on the
 * route of the app. The app itself doesn't need to know.
 *
 * It saves or asks on its own before any navigation, also when the view stays on its route and only
 * shows another file, e.g. from a link. A view that keeps the open file somewhere else than in the
 * route has to await `confirmClose` before it shows another one or removes the app.
 */
const {
  location,
  isInline = false,
  label = undefined
} = defineProps<{
  /** The route that opens the file, from the action of its app. Another app needs another `key`. */
  location: RouteLocationRaw
  /** Shows a text without toolbar and scrollbar, as a part of a longer view. Can't change later. */
  isInline?: boolean
  /** What the view calls the file, if that is not its name. For screen readers. */
  label?: string
}>()

const emit = defineEmits<{
  /** The app moved on to another file, e.g. the next image. */
  (e: 'fileChanged', fileId: string): void
}>()

const context: EmbeddedAppContext = {
  isInline,
  label: () => label,
  editor: shallowRef<EmbeddedAppContext['editor']['value']>(null),
  topBar: shallowRef<EmbeddedAppContext['topBar']['value']>(null),
  confirmClose: shallowRef<EmbeddedAppContext['confirmClose']['value']>(null)
}

defineExpose({
  /** The props for an `AppTopBar` with the actions of the app, null as long as it has no file. */
  topBar: context.topBar,
  /** The editor of a text, for the toolbar of an inline app. */
  editor: context.editor,
  /** Saves pending changes. Resolves to false if the app has to stay open. */
  confirmClose
})

// a second call while the first one still saves has to wait for the same result
let closing: Promise<boolean> | null = null
function confirmClose() {
  closing ??= Promise.resolve(unref(context.confirmClose)?.() ?? true).finally(() => {
    closing = null
  })
  return closing
}

// the app itself takes care of leaving the route
onBeforeRouteUpdate(() => confirmClose())

const outerRouter = useRouter()
const { router, route, setLocation } = createEmbeddedRouter(outerRouter, location, {
  onFileChanged: (fileId) => emit('fileChanged', fileId)
})

provide('$router', router)
provide(routerKey, router)
provide(routeLocationKey, route)
provide(embeddedAppContextKey, context)

const appComponent = resolveAppComponent()

function resolveAppComponent(): Component | null {
  const component = unref(router.currentRoute).matched.at(-1)?.components?.default
  if (!component) {
    return null
  }
  // a function is a route component that gets loaded on demand
  if (typeof component === 'function' && !('setup' in component)) {
    return defineAsyncComponent({
      loader: component as () => Promise<Component>,
      loadingComponent: AppLoadingSpinner
    })
  }
  return markRaw(component as Component)
}

// follow the view to another file, unless the app went there itself
watch(
  () => outerRouter.resolve(location).fullPath,
  () => {
    const fileId = queryItemAsString(outerRouter.resolve(location).query.fileId)
    if (!fileId || fileId !== queryItemAsString(unref(router.currentRoute).query.fileId)) {
      setLocation(location)
    }
  }
)
</script>
