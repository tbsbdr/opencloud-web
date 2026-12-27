import { markRaw, unref } from 'vue'
import { useEventListener } from '@vueuse/core'
import { useGettext } from 'vue3-gettext'
import { defineLazyComponent, type FileAction, useModals } from '@opencloud-eu/web-pkg'
import { isTextPageName } from '../helpers/pages'
import { useIsOpenPage } from './useIsOpenPage'
import { useOpenPage } from './useOpenPage'

const ShortcutsList = defineLazyComponent(() => import('../components/ShortcutsList.vue'))

/** The overview of what the keyboard can do in a page, in its menu and with Ctrl or Cmd and /. */
export function useShortcutsAction() {
  const { $gettext } = useGettext()
  const isOpenPage = useIsOpenPage()
  const { openPage } = useOpenPage()
  const modalStore = useModals()

  function isTextPageOpen() {
    const file = unref(openPage)?.file
    return !!file && isTextPageName(file.name)
  }

  function showShortcuts() {
    modalStore.dispatchModal({
      title: $gettext('Keyboard shortcuts'),
      customComponent: markRaw(ShortcutsList),
      hideConfirmButton: true
    })
  }

  useEventListener(document, 'keydown', (event) => {
    if (event.key !== '/' || !(event.metaKey || event.ctrlKey)) {
      return
    }
    if (isTextPageOpen() && !modalStore.modals.length) {
      event.preventDefault()
      showShortcuts()
    }
  })

  const action: FileAction = {
    name: 'page-shortcuts',
    icon: 'keyboard-box',
    label: () => $gettext('Keyboard shortcuts'),
    isVisible: ({ resources }) => isOpenPage(resources) && isTextPageOpen(),
    handler: showShortcuts,
    class: 'oc-files-actions-page-shortcuts'
  }
  return { action }
}
