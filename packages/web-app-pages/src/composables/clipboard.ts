import { useGettext } from 'vue3-gettext'
import { useMessages } from '@opencloud-eu/web-pkg'

/** Copies a link and says so; the browser may refuse without a user gesture or permission. */
export function useCopyLink() {
  const { $gettext } = useGettext()
  const { showMessage, showErrorMessage } = useMessages()

  return async function copyLink(url: string, done = $gettext('Link copied')) {
    try {
      await navigator.clipboard.writeText(url)
      showMessage({ title: done })
    } catch (e) {
      showErrorMessage({ title: $gettext('Link could not be copied'), errors: [e as Error] })
    }
  }
}
