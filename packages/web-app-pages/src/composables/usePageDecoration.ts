import { computed, unref, watch } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import type { TextEditorInstance } from '@opencloud-eu/web-pkg/editor'
import { getPageProperties, PageProperties } from '../helpers/pageProperties'
import { usePageProperties } from './usePageProperties'

/** Icon, cover and website options of the open page. They are part of the note, like its text. */
export function usePageDecoration({
  space,
  resource,
  textEditor
}: {
  space: () => SpaceResource
  /** the file, or the folder for the page of a folder */
  resource: () => Resource | undefined
  /** the editor of the open page, null until it is there */
  textEditor: () => TextEditorInstance | null | undefined
}) {
  const { getProperties, setProperties, loadProperties } = usePageProperties()

  // everything else that shows the page follows right away
  watch(
    [resource, () => unref(textEditor()?.properties)],
    ([page, properties]) => {
      if (!page) {
        return
      }
      if (properties) {
        setProperties(space(), page, getPageProperties(properties))
      } else {
        // the editor takes a moment
        loadProperties(space(), page)
      }
    },
    // after rendering, until then it can still be the editor of the page before
    { immediate: true, flush: 'post' }
  )
  const properties = computed(() => (resource() ? getProperties(space(), resource()) : {}))

  // Markdown has no place for them
  const canDecorate = computed(() => !!textEditor()?.hasProperties && !unref(textEditor().readonly))

  /** Empty values get removed. */
  function decorate(patch: PageProperties) {
    Object.entries(patch).forEach(([name, value]) =>
      textEditor().setProperty(name, value || undefined)
    )
  }

  return { properties, canDecorate, decorate }
}
