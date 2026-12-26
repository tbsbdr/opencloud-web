import { shallowRef } from 'vue'
import type { Resource } from '@opencloud-eu/web-client'
import type { EmbeddedApp } from '@opencloud-eu/web-pkg'
import type { PageComments } from './usePageComments'
import type { TextAi } from './useTextAi'

/** What the view shows right now, for everything around it. */
export interface OpenPage {
  /** undefined as long as the user writes the first words into a folder */
  file?: Resource
  /** the app that shows the file, null until it is there */
  app: InstanceType<typeof EmbeddedApp> | null
  comments: PageComments
  ai: TextAi
  /** Saves pending changes. Resolves to false if the page has to stay open. */
  save: () => Promise<boolean>
}

// there is only one view at a time
const openPage = shallowRef<OpenPage | null>(null)

/** The page that is open in the view, null if there is none. */
export function useOpenPage() {
  return { openPage }
}
