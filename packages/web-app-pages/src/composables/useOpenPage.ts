import { shallowRef } from 'vue'
import type { Resource } from '@opencloud-eu/web-client'
import type { EmbeddedApp } from '@opencloud-eu/web-pkg'

/** What the view shows right now, for everything around it. */
export interface OpenPage {
  file: Resource
  /** the app that shows the file, null until it is there */
  app: InstanceType<typeof EmbeddedApp> | null
}

// there is only one view at a time
const openPage = shallowRef<OpenPage | null>(null)

/** The page that is open in the view, null if there is none. */
export function useOpenPage() {
  return { openPage }
}
