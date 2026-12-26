import { computed, markRaw, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import {
  type ActionExtension,
  type ApplicationInformation,
  defineLazyComponent,
  defineWebApplication,
  type FolderViewExtension,
  type NavTreeExtension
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
import { isIndexFile, pageIdQueryName, pagesViewMode } from './helpers/pages'

// only for those who use it, the app itself is loaded with every start
const PagesView = defineLazyComponent(() => import('./components/PagesView.vue'))

const extensionPrefix = 'com.github.opencloud-eu.web.pages'

export default defineWebApplication({
  setup() {
    const { $gettext } = useGettext()
    const { canShowPages } = usePagesMode()
    const { openPage } = useOpenPage()
    const { action: openPageAction } = useOpenPageAction()
    const { action: addSubpageAction } = useAddSubpageAction()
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

    const extensions = computed(() => [folderView, navTreeExtension, defaultAction, addSubpage])

    return { appInfo, translations, extensions }
  }
})
