import { type Ref, watch } from 'vue'
import { holdPage } from '../helpers/pageLock'

/** Lets the other tabs of the browser know that the page is open, as long as it is. */
export function useHoldPage(fileId: Readonly<Ref<string | undefined>>) {
  watch(
    fileId,
    (id, _oldId, onCleanup) => {
      if (id) {
        onCleanup(holdPage(id))
      }
    },
    { immediate: true }
  )
}
