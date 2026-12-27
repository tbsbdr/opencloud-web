import { inject, InjectionKey, ShallowRef } from 'vue'
import type { ComponentProps } from 'vue-component-type-helpers'
import type { TextEditorInstance } from '../../editor'
import type AppTopBar from '../AppTopBar.vue'

/** Connects an embedded app with the view around it, see `EmbeddedApp`. */
export interface EmbeddedAppContext {
  /**
   * The app is a part of something longer: it grows with its content, the view scrolls and brings
   * the toolbar. Apps that can't do that ignore it.
   */
  isInline: boolean
  /** What the view calls the file, for screen readers. The name of the file if there is nothing. */
  label?: () => string | undefined
  /** The text editor of the app, for a view with its own toolbar. Null for all other apps. */
  editor: ShallowRef<TextEditorInstance | null>
  /** What the app would show in the top bar, null as long as it has no file. */
  topBar: ShallowRef<ComponentProps<typeof AppTopBar> | null>
  /** Saves pending changes. Resolves to false if the app has to stay open. */
  confirmClose: ShallowRef<(() => Promise<boolean>) | null>
}

export const embeddedAppContextKey: InjectionKey<EmbeddedAppContext> = Symbol('embeddedAppContext')

/** The context of an embedded app, null for an app on its own route. */
export function useEmbeddedAppContext(): EmbeddedAppContext | null {
  return inject(embeddedAppContextKey, null)
}
