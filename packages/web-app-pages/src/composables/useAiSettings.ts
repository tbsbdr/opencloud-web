import { markRaw } from 'vue'
import { useGettext } from 'vue3-gettext'
import { defineLazyComponent, useMessages, useModals } from '@opencloud-eu/web-pkg'
import { AiServiceError } from './useAi'

const AiSettingsModal = defineLazyComponent(() => import('../components/AiSettingsModal.vue'))

/** The dialog that connects an AI service, and the message for when it doesn't answer. */
export function useAiSettings() {
  const { $gettext } = useGettext()
  const { showErrorMessage } = useMessages()
  const { dispatchModal } = useModals()

  function openSettings() {
    dispatchModal({
      title: $gettext('AI service'),
      confirmText: $gettext('Save'),
      customComponent: markRaw(AiSettingsModal)
    })
  }

  function showAiError(error: Error) {
    console.error(error)
    if (error instanceof AiServiceError) {
      showErrorMessage({
        title: $gettext('The AI service reported an error'),
        desc: error.message,
        errors: [error]
      })
      return
    }
    showErrorMessage({
      title: $gettext('The AI service did not answer'),
      desc: $gettext(
        'Check its address in the AI settings. Your administrator may have to allow it in the security policy (CSP) of OpenCloud.'
      ),
      errors: [error]
    })
  }

  return { openSettings, showAiError }
}
