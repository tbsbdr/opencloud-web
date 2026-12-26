import { unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { FileAction, FileActionOptions } from '@opencloud-eu/web-pkg'
import { useAiSettings } from './useAiSettings'
import { useIsOpenPage } from './useIsOpenPage'
import { useOpenPage } from './useOpenPage'

/** What AI can do with the open page as a whole, and the way to its settings. */
export function usePageAiAction() {
  const { $gettext } = useGettext()
  const isOpenPage = useIsOpenPage()
  const { openPage } = useOpenPage()
  const { openSettings } = useAiSettings()

  function isVisible({ resources }: FileActionOptions) {
    return isOpenPage(resources) && unref(unref(openPage).ai.isAvailable)
  }

  const action: FileAction = {
    name: 'page-ai',
    icon: 'sparkling',
    label: () => $gettext('AI'),
    isVisible,
    handler: () => undefined,
    children: [
      {
        name: 'page-ai-summarize',
        icon: 'file-list',
        label: () => $gettext('Summarize page'),
        isVisible,
        handler: () => unref(openPage)?.ai.runOnPage('summarize')
      },
      {
        name: 'page-ai-continue',
        icon: 'edit-2',
        label: () => $gettext('Continue writing'),
        isVisible,
        handler: () => unref(openPage)?.ai.runOnPage('continue')
      },
      {
        name: 'page-ai-settings',
        icon: 'settings-3',
        label: () => $gettext('Connect AI service …'),
        isVisible,
        handler: openSettings
      }
    ],
    class: 'oc-files-actions-page-ai'
  }

  return { action }
}
