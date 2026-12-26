import { onBeforeUnmount } from 'vue'
import { useRouter } from '@opencloud-eu/web-pkg'
import { pageHooks } from './usePagesFs'

/**
 * The Yjs room is only written to disk by the clients, so the open page is saved before the
 * route changes and before tree operations move files (pageHooks.flush).
 */
export function usePageGuards(flush: () => Promise<void>) {
  const router = useRouter()
  pageHooks.flush = flush
  const removeGuard = router.beforeEach(async (to, from) => {
    if (to.path !== from.path) {
      await flush()
    }
  })

  // AppWrapper closes the app on an Escape that reaches the page body; in Pages Escape only
  // dismisses menus, leaving happens through the navigation
  function keepOpenOnEscape(e: KeyboardEvent) {
    if (e.key === 'Escape' && e.target === document.body) {
      e.preventDefault()
    }
  }
  document.addEventListener('keydown', keepOpenOnEscape, true)

  onBeforeUnmount(() => {
    document.removeEventListener('keydown', keepOpenOnEscape, true)
    removeGuard()
    if (pageHooks.flush === flush) {
      pageHooks.flush = async () => {}
    }
  })
}
