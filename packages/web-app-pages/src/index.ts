import { computed, markRaw, unref } from 'vue'
import type { RouteRecordRaw } from 'vue-router'
import { useGettext } from 'vue3-gettext'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  type ActionExtension,
  type ApplicationInformation,
  defineLazyComponent,
  defineWebApplication,
  type FolderViewExtension,
  type NavTreeExtension,
  type SidebarPanelExtension,
  useResourcesStore
} from '@opencloud-eu/web-pkg'
import translations from 'virtual:l10n/web-app-pages'
import PageControls from './components/PageControls.vue'
import { useAddSubpageAction } from './composables/useAddSubpageAction'
import { useFolderMetaSync } from './composables/useFolderMetaSync'
import { useOpenPage } from './composables/useOpenPage'
import { useOpenPageAction } from './composables/useOpenPageAction'
import { usePagesMode } from './composables/usePagesMode'
import { usePagesNavTree } from './composables/usePagesNavTree'
import { usePagesRoute } from './composables/usePagesRoute'
import { websiteRouteName } from './helpers/website'
import { commentsPanelName, isIndexFile, pageIdQueryName, pagesViewMode } from './helpers/pages'

// only for those who use it, the app itself is loaded with every start
const PagesView = defineLazyComponent(() => import('./components/PagesView.vue'))
const CommentsPanel = defineLazyComponent(() => import('./components/CommentsPanel.vue'))

const extensionPrefix = 'com.github.opencloud-eu.web.pages'

export default defineWebApplication({
  setup() {
    const { $gettext } = useGettext()
    const { canShowPages } = usePagesMode()
    const { openPage } = useOpenPage()
    const { action: openPageAction } = useOpenPageAction()
    const { action: addSubpageAction } = useAddSubpageAction()
    const navTree = usePagesNavTree()
    const resourcesStore = useResourcesStore()
    usePagesRoute()
    useFolderMetaSync()

    const appInfo: ApplicationInformation = {
      name: $gettext('Pages'),
      id: 'pages',
      icon: 'book-open'
    }

    const folderView: FolderViewExtension = {
      id: `${extensionPrefix}.folder-view`,
      type: 'folderView',
      extensionPointIds: ['app.files.folder-views.folder'],
      folderView: {
        name: pagesViewMode,
        label: $gettext('Pages'),
        icon: { name: 'book-open', fillType: 'line' },
        component: markRaw(PagesView),
        controls: markRaw(PageControls),
        layout: 'full',
        isAvailable: ({ space }) => canShowPages(space),
        confirmLeave: async () => (await unref(openPage)?.save()) ?? true,
        queryItems: [pageIdQueryName],
        // the index file belongs to its folder, which the breadcrumbs show anyway
        getOpenFile: () => {
          const file = unref(openPage)?.file
          return file && !isIndexFile(file) ? file : undefined
        }
      }
    }
    const navTreeExtension: NavTreeExtension = {
      id: `${extensionPrefix}.nav-tree`,
      type: 'navTree',
      extensionPointIds: ['app.files.nav-tree'],
      navTree
    }
    const defaultAction: ActionExtension = {
      id: `${extensionPrefix}.default-action`,
      type: 'action',
      extensionPointIds: ['global.files.default-action'],
      action: openPageAction
    }

    const addSubpage: ActionExtension = {
      id: `${extensionPrefix}.add-subpage`,
      type: 'action',
      extensionPointIds: ['global.files.context-actions'],
      action: addSubpageAction
    }

    const commentsPanel: SidebarPanelExtension<SpaceResource, Resource, Resource> = {
      id: `${extensionPrefix}.comments`,
      type: 'sidebarPanel',
      extensionPointIds: ['global.files.sidebar'],
      panel: {
        name: commentsPanelName,
        icon: { name: 'chat-3', fillType: 'line' },
        title: () => $gettext('Comments'),
        component: markRaw(CommentsPanel),
        // the sidebar shows the folder of the open page, unless the user selected something else
        isVisible: ({ items }) => {
          const { file, comments } = unref(openPage) ?? {}
          return (
            !!comments?.isAvailable &&
            items?.length === 1 &&
            [file.id, resourcesStore.currentFolder?.id].includes(items[0].id)
          )
        }
      }
    }

    const extensions = computed(() => [
      folderView,
      navTreeExtension,
      defaultAction,
      addSubpage,
      commentsPanel
    ])

    const routes: RouteRecordRaw[] = [
      {
        path: '/website/:token/:item(.*)*',
        name: websiteRouteName,
        component: () => import('./components/website/WebsiteView.vue'),
        meta: { authContext: 'anonymous', layout: 'bare', title: $gettext('Website') }
      }
    ]

    return { appInfo, routes, translations, extensions }
  }
})
