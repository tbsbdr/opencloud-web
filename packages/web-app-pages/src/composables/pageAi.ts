import { markRaw, unref, type Ref } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { Editor, JSONContent } from '@tiptap/core'
import { useLoadingService, useMessages, useModals } from '@opencloud-eu/web-pkg'
import { type AiTask, useAi } from './ai'
import { usePageFormats } from './pageFormats'
import AiSettingsModal from '../components/AiSettingsModal.vue'

/**
 * AI on the selection or the whole page. Rewrite and translate replace the selection; a
 * summary or continuation goes below it, a page summary into an info box at the top.
 * Everything lands as one undoable step.
 */
export function usePageAi(editor: Readonly<Ref<Editor | null>>) {
  const { $gettext, current } = useGettext()
  const { showErrorMessage } = useMessages()
  const loadingService = useLoadingService()
  const { dispatchModal } = useModals()
  const { configured, run } = useAi()
  const { markdown } = usePageFormats()

  function openSettings() {
    dispatchModal({
      title: $gettext('AI service'),
      confirmText: $gettext('Save'),
      customComponent: markRaw(AiSettingsModal)
    })
  }

  async function ask(task: AiTask, doc: JSONContent, language?: string) {
    if (!unref(configured)) {
      openSettings()
      return null
    }
    try {
      // the global progress bar shows that the answer is on its way
      const answer = await loadingService.addTask(() =>
        run(task, markdown().toMarkdown(doc), language)
      )
      return markdown().fromMarkdown(answer).content ?? []
    } catch (e) {
      showErrorMessage({
        title: $gettext('The AI service could not be reached'),
        desc: $gettext(
          'Check its address in the AI settings. Your administrator may have to allow it in the security policy (CSP) of OpenCloud.'
        ),
        errors: [e as Error]
      })
      return null
    }
  }

  async function onSelection(task: AiTask, language?: string) {
    const ed = unref(editor)
    if (!ed || ed.state.selection.empty) {
      return
    }
    const { from, to, $to } = ed.state.selection
    const content = await ask(task, ed.state.doc.cut(from, to).toJSON(), language)
    if (!content) {
      return
    }
    if (task === 'rewrite' || task === 'translate') {
      ed.chain().focus().insertContentAt({ from, to }, content).run()
    } else {
      ed.chain().focus().insertContentAt($to.after(1), content).run()
    }
  }

  async function onPage(task: 'summarize' | 'continue') {
    const ed = unref(editor)
    if (!ed) {
      return
    }
    const content = await ask(task, ed.getJSON())
    if (!content) {
      return
    }
    if (task === 'summarize') {
      ed.chain()
        .focus()
        .insertContentAt(0, { type: 'callout', attrs: { variant: 'info' }, content })
        .run()
    } else {
      ed.chain().focus().insertContentAt(ed.state.doc.content.size, content).run()
    }
  }

  /** the UI language by its own name, e.g. "Deutsch"; English needs no second entry */
  const uiLanguage = current.startsWith('en')
    ? null
    : new Intl.DisplayNames([current], { type: 'language' }).of(current.split('_')[0]) || null

  return { configured, openSettings, onSelection, onPage, uiLanguage }
}
