import { onBeforeUnmount, unref, type Ref } from 'vue'

/** Scrolls to the heading of a `?section=<toc id>` link (a #hash doesn't survive the login redirect). */
export function useSectionScroll(body: Readonly<Ref<HTMLElement | null>>) {
  const id = new URLSearchParams(window.location.search).get('section')
  if (!id) {
    return
  }
  // the page content arrives via Yjs after mount, so poll briefly for the heading
  let tries = 0
  const timer = setInterval(() => {
    const el = unref(body)?.querySelector(`[data-toc-id="${CSS.escape(id)}"]`)
    if (el || ++tries > 25) {
      clearInterval(timer)
      el?.scrollIntoView({ block: 'start' })
    }
  }, 200)
  onBeforeUnmount(() => clearInterval(timer))
}
