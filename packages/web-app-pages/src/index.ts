import { computed, defineAsyncComponent, markRaw } from 'vue'
import { useGettext } from 'vue3-gettext'
import {
  AppMenuItemExtension,
  CustomComponentExtension,
  FloatingActionButtonExtension,
  defineWebApplication
} from '@opencloud-eu/web-pkg'
import translations from 'virtual:l10n'
// TODO: from source like vite.config.ts, use '@opencloud-eu/extension-sdk/tailwind.css' once the SDK is published
import '../../extension-sdk/src/tailwind.css'
import { PAGE_EXTS } from './composables/pageTree'

// the entry only registers the app; everything else loads on first use
const NewMenu = defineAsyncComponent(() => import('./components/NewMenu.vue'))
const PagesNav = defineAsyncComponent(() => import('./components/PagesNav.vue'))

export default defineWebApplication({
  setup() {
    const { $gettext } = useGettext()
    const appInfo = {
      name: $gettext('Pages'),
      id: 'pages',
      icon: 'book-2',
      color: '#20434f',
      // Pages is the default opener for these; "Open with" still offers the Notes app
      extensions: PAGE_EXTS.map((extension) => ({
        extension,
        hasPriority: true,
        routeName: 'pages'
      }))
    }

    const menuItem: AppMenuItemExtension = {
      id: 'app.pages.menuItem',
      type: 'appMenuItem',
      label: () => appInfo.name,
      color: appInfo.color,
      icon: appInfo.icon,
      priority: 25,
      path: '/pages'
    }

    // same New button and sidebar slot as Files and Mail
    const newButton: FloatingActionButtonExtension = {
      id: 'app.pages.floating-action-button.new',
      extensionPointIds: ['app.pages.floating-action-button'],
      type: 'floatingActionButton',
      icon: 'add',
      label: () => $gettext('New'),
      mode: () => 'drop',
      dropComponent: markRaw(NewMenu)
    }
    const nav: CustomComponentExtension = {
      id: 'app.pages.sidebar-nav.main-content',
      extensionPointIds: ['app.pages.sidebar-nav.main'],
      type: 'customComponent',
      content: markRaw(PagesNav)
    }

    return {
      appInfo,
      translations,
      routes: [
        {
          path: '/site/:token/:item(.*)?',
          name: 'pages-site',
          // loaded on demand: keeps the editor (tiptap) out of the app entry
          component: () => import('./components/SiteView.vue'),
          meta: { authContext: 'anonymous', title: $gettext('Website') }
        },
        {
          path: '/:driveAliasAndItem(.*)?',
          name: 'pages',
          component: () => import('./components/PagesLayout.vue'),
          meta: { authContext: 'user', title: $gettext('Pages') }
        }
      ],
      extensions: computed(() => [menuItem, newButton, nav])
    }
  }
})
