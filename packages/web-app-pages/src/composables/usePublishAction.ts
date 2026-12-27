import { useGettext } from 'vue3-gettext'
import { FileAction, useSideBar } from '@opencloud-eu/web-pkg'
import { publishPanelName } from '../helpers/pages'
import { useWebsiteTargets } from './usePublishing'

/** The way to the panel from the menu of the open page. */
export function usePublishAction() {
  const { $gettext } = useGettext()
  const { openSideBarPanel } = useSideBar()
  const { getTargets } = useWebsiteTargets()

  const action: FileAction = {
    name: 'publish-website',
    icon: 'global',
    label: () => $gettext('Publish as website'),
    isVisible: ({ space, resources }) =>
      resources?.length === 1 &&
      Object.values(getTargets(space)).some(({ id }) => id === resources[0].id),
    handler: () => openSideBarPanel(publishPanelName),
    class: 'oc-files-actions-publish-website'
  }

  return { action }
}
