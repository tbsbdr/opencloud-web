import { computed, unref, watch } from 'vue'
import { useClipboard, useIntervalFn } from '@vueuse/core'
import { useGettext } from 'vue3-gettext'
import type { Resource } from '@opencloud-eu/web-client'
import { queryItemAsString, useMessages, useRouteQuery, useRouter } from '@opencloud-eu/web-pkg'
import type { EditorAction, TextEditorInstance } from '@opencloud-eu/web-pkg/editor'
import { isNoteName, sectionQueryName } from '../helpers/pages'
import type { Editor } from '../helpers/trackRange'

// the attribute of the headings with the id for the table of contents
const idAttribute = 'data-toc-id'
const retryTime = 200
// ten seconds, a big page takes a while
const maxTries = 50

/** Copies links that lead to a section of the open page, and scrolls to the one of the route. */
export function useSectionLinks({
  file,
  textEditor
}: {
  file: () => Resource | undefined
  textEditor: () => TextEditorInstance | null | undefined
}) {
  const { $gettext } = useGettext()
  const router = useRouter()
  const { showMessage } = useMessages()
  const { copy } = useClipboard({ legacy: true })
  const sectionQuery = useRouteQuery(sectionQueryName)
  const sectionId = computed(() => queryItemAsString(unref(sectionQuery)))

  function findSectionId({ state: { doc, selection } }: Editor) {
    let id: string | undefined
    doc.nodesBetween(0, selection.to, (node) => {
      if (node.type.name === 'heading') {
        id = node.attrs[idAttribute] || undefined
      }
    })
    return id
  }

  async function copySectionLink(editor: Editor) {
    // without a heading above it is the page itself
    const query = {
      ...unref(router.currentRoute).query,
      [sectionQueryName]: findSectionId(editor)
    }
    await copy(new URL(router.resolve({ query }).href, window.location.origin).href)
    showMessage({ title: $gettext('The link to the section has been copied to your clipboard.') })
  }

  const action: EditorAction = {
    id: 'copy-section-link',
    title: $gettext('Copy link to section'),
    icon: 'link',
    // it is about the block and not about the selected text
    showInToolbar: false,
    toolbarAction: copySectionLink
  }
  // other formats don't store the ids
  const actions = computed(() => (file() && isNoteName(file().name) ? [action] : []))

  // the editor is there before its text is, and before anybody can see it
  let tries = 0
  const { pause, resume } = useIntervalFn(scrollToSection, retryTime, { immediate: false })
  function scrollToSection() {
    const dom = unref(textEditor()?.editor)?.view.dom
    const heading = dom?.querySelector(`[${idAttribute}="${CSS.escape(unref(sectionId))}"]`)
    if (heading?.isConnected || ++tries > maxTries) {
      pause()
      heading?.scrollIntoView({ block: 'start' })
    }
  }
  watch(
    [() => file()?.fileId, sectionId],
    ([, id]) => {
      pause()
      if (id) {
        tries = 0
        resume()
      }
    },
    { immediate: true }
  )

  return { actions }
}
