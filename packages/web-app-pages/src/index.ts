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
  type SidebarPanelExtension
} from '@opencloud-eu/web-pkg'
import translations from 'virtual:l10n/web-app-pages'
import PageControls from './components/PageControls.vue'
import { useAddSubpageAction } from './composables/useAddSubpageAction'
import { useFolderMetaSync } from './composables/useFolderMetaSync'
import { useConvertToPageAction } from './composables/useConvertToPageAction'
import { useExportPageAction } from './composables/useExportPageAction'
import { useImportPageAction } from './composables/useImportPageAction'
import { useIsOpenPage } from './composables/useIsOpenPage'
import { useOpenPage } from './composables/useOpenPage'
import { useOpenPageAction } from './composables/useOpenPageAction'
import { usePageAiAction } from './composables/usePageAiAction'
import { usePagesMode } from './composables/usePagesMode'
import { usePagesNavTree } from './composables/usePagesNavTree'
import { usePagesRoute } from './composables/usePagesRoute'
import { usePublishAction } from './composables/usePublishAction'
import { useWebsiteTargets } from './composables/usePublishing'
import { useShortcutsAction } from './composables/useShortcutsAction'
import { useTidyUpAction } from './composables/useTidyUpAction'
import { websiteRouteName } from './helpers/website'
import {
  commentsPanelName,
  isIndexFile,
  pageIdQueryName,
  pagesViewMode,
  publishPanelName
} from './helpers/pages'

// only for those who use it, the app itself is loaded with every start
const PagesView = defineLazyComponent(() => import('./components/PagesView.vue'))
const PublishPanel = defineLazyComponent(() => import('./components/PublishPanel.vue'))
const CommentsPanel = defineLazyComponent(() => import('./components/CommentsPanel.vue'))

const extensionPrefix = 'com.github.opencloud-eu.web.pages'

export default defineWebApplication({
  setup() {
    const { $gettext } = useGettext()
    const { canShowPages } = usePagesMode()
    const { openPage } = useOpenPage()
    const isOpenPage = useIsOpenPage()
    const { action: openPageAction } = useOpenPageAction()
    const { action: addSubpageAction } = useAddSubpageAction()
    const { action: publishAction } = usePublishAction()
    const { action: convertToPageAction } = useConvertToPageAction()
    const { action: exportPageAction } = useExportPageAction()
    const { action: importPageAction } = useImportPageAction()
    const { action: pageAiAction } = usePageAiAction()
    const { action: tidyUpAction } = useTidyUpAction()
    const { action: shortcutsAction } = useShortcutsAction()
    const { getTargets } = useWebsiteTargets()
    const navTree = usePagesNavTree()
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
        isVisible: ({ items }) => isOpenPage(items) && unref(openPage).comments.isAvailable
      }
    }

    const importPage: ActionExtension = {
      id: `${extensionPrefix}.import`,
      type: 'action',
      extensionPointIds: ['app.files.upload-menu'],
      action: importPageAction
    }
    const convertToPage: ActionExtension = {
      id: `${extensionPrefix}.convert`,
      type: 'action',
      extensionPointIds: ['global.files.context-actions'],
      action: convertToPageAction
    }
    const exportPage: ActionExtension = {
      id: `${extensionPrefix}.export`,
      type: 'action',
      extensionPointIds: ['global.files.context-actions'],
      action: exportPageAction
    }
    const pageAi: ActionExtension = {
      id: `${extensionPrefix}.ai`,
      type: 'action',
      extensionPointIds: ['global.files.context-actions'],
      action: pageAiAction
    }
    const tidyUp: ActionExtension = {
      id: `${extensionPrefix}.tidy-up`,
      type: 'action',
      extensionPointIds: ['global.files.context-actions'],
      action: tidyUpAction
    }
    const shortcuts: ActionExtension = {
      id: `${extensionPrefix}.shortcuts`,
      type: 'action',
      extensionPointIds: ['global.files.context-actions'],
      action: shortcutsAction
    }
    const publish: ActionExtension = {
      id: `${extensionPrefix}.publish`,
      type: 'action',
      extensionPointIds: ['global.files.context-actions'],
      action: publishAction
    }
    const publishPanel: SidebarPanelExtension<SpaceResource, Resource, Resource> = {
      id: `${extensionPrefix}.publish-panel`,
      type: 'sidebarPanel',
      extensionPointIds: ['global.files.sidebar'],
      panel: {
        name: publishPanelName,
        icon: { name: 'global', fillType: 'line' },
        title: () => $gettext('Website'),
        component: markRaw(PublishPanel),
        isVisible: ({ root, items }) =>
          isOpenPage(items) && Object.keys(getTargets(root)).length > 0
      }
    }

    const extensions = computed(() => [
      folderView,
      navTreeExtension,
      defaultAction,
      addSubpage,
      commentsPanel,
      importPage,
      convertToPage,
      exportPage,
      pageAi,
      tidyUp,
      publish,
      publishPanel,
      shortcuts
    ])

    const routes: RouteRecordRaw[] = [
      {
        path: '/new',
        name: 'pages-new',
        component: () => import('./components/NewPage.vue'),
        meta: { authContext: 'user', title: $gettext('New page') }
      },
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
