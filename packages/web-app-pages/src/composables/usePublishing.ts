import { computed, ref, unref, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import { isPublicSpaceResource, LinkShare, Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  useAbility,
  useCanShare,
  useClientService,
  useMessages,
  useModals,
  useResourcesStore,
  useRouter,
  useSharesStore
} from '@opencloud-eu/web-pkg'
import { getCommentThreads } from '../helpers/comments'
import { getPageTitle, isIndexFile, isTextPageName } from '../helpers/pages'
import type { PageProperties } from '../helpers/pageProperties'
import { normalizePath } from '../helpers/path'
import { websiteQuery, websiteRouteName } from '../helpers/website'
import { useOpenPage } from './useOpenPage'
import { usePageDecoration } from './usePageDecoration'
import { useWebsiteLinks, websiteLinkName } from './useWebsiteLinks'

export type WebsiteScope = 'page' | 'folder'

/** What of the open page can become a website: the page, and its folder if it is the page of one. */
export function useWebsiteTargets() {
  const { openPage } = useOpenPage()
  const resourcesStore = useResourcesStore()
  const ability = useAbility()
  const { canShare } = useCanShare()

  function getTargets(space: SpaceResource) {
    // a link can't show what is in a vault
    const canPublish = (resource: Resource) => !resource.isInVault && canShare({ space, resource })
    const targets: Partial<Record<WebsiteScope, Resource>> = {}
    const file = unref(openPage)?.file
    if (
      !file ||
      !isTextPageName(file.name) ||
      isPublicSpaceResource(space) ||
      !ability.can('create-all', 'PublicLink')
    ) {
      return targets
    }
    if (canPublish(file)) {
      targets.page = file
    }
    const { currentFolder } = resourcesStore
    // that would be everything in the space
    const isRoot = normalizePath(currentFolder?.path) === '/'
    if (isIndexFile(file) && currentFolder && !isRoot && canPublish(currentFolder)) {
      targets.folder = currentFolder
    }
    return targets
  }

  return { getTargets }
}

/** Publishes the open page as a website: a public link that gets shown in another way. */
export function usePublishing(space: () => SpaceResource) {
  const { $gettext } = useGettext()
  const router = useRouter()
  const clientService = useClientService()
  const resourcesStore = useResourcesStore()
  const sharesStore = useSharesStore()
  const { dispatchModal } = useModals()
  const { showMessage, showErrorMessage } = useMessages()
  const { getTargets } = useWebsiteTargets()
  const targets = computed(() => getTargets(space()))

  const { links, state, loadLinks, reload } = useWebsiteLinks({
    space,
    resources: () => Object.values(unref(targets))
  })
  function findLink(resource: Resource | undefined) {
    return unref(links).find(({ resourceId }) => resourceId === resource?.id)
  }

  const selectedScope = ref<WebsiteScope | null>(null)
  const scope = computed<WebsiteScope>({
    get: () => {
      const { folder, page } = unref(targets)
      const published = findLink(folder) ? 'folder' : findLink(page) ? 'page' : null
      return unref(selectedScope) ?? published ?? (folder ? 'folder' : 'page')
    },
    set: (value) => {
      selectedScope.value = value
    }
  })
  const target = computed(() => unref(targets)[unref(scope)])
  const link = computed<LinkShare | undefined>(() => findLink(unref(target)))

  // how the website looks is part of its address, it is only stored to show the same one again
  const { openPage } = useOpenPage()
  const { properties, canDecorate, decorate } = usePageDecoration({
    space,
    resource: () => unref(target),
    textEditor: () => unref(openPage)?.app?.editor
  })
  // Markdown can't store it, the address is right until the user leaves the page then
  const unstoredWebsite = ref<PageProperties['website']>()
  watch(
    () => unref(target)?.id,
    () => {
      unstoredWebsite.value = undefined
    }
  )
  const website = computed(() => unref(unstoredWebsite) ?? unref(properties).website ?? {})
  function changeWebsite(patch: PageProperties['website']) {
    const changed = { ...unref(website), ...patch }
    if (unref(canDecorate)) {
      decorate({ website: changed })
    } else {
      unstoredWebsite.value = changed
    }
  }
  const showNavigation = computed({
    get: () => !unref(website).hideNavigation,
    set: (value) => changeWebsite({ hideNavigation: !value })
  })
  const showUpdated = computed({
    get: () => !unref(website).hideUpdated,
    set: (value) => changeWebsite({ hideUpdated: !value })
  })

  /** The website doesn't show them, but they are in the file that visitors load. */
  const hasComments = computed(
    () =>
      Object.keys(getCommentThreads(unref(unref(openPage)?.app?.editor?.properties) ?? {})).length >
      0
  )

  const url = computed(() => {
    if (!unref(link)) {
      return ''
    }
    const { href } = router.resolve({
      name: websiteRouteName,
      params: { token: unref(link).webUrl.split('/').pop() },
      query: {
        [websiteQuery.title]: getPageTitle(
          space(),
          isIndexFile(unref(target)) ? resourcesStore.currentFolder : unref(target)
        ),
        ...(!unref(showNavigation) && { [websiteQuery.navigation]: '0' }),
        ...(!unref(showUpdated) && { [websiteQuery.updated]: '0' })
      }
    })
    return new URL(href, window.location.origin).href
  })

  /** Throws if it failed, e.g. because of the password. */
  async function publish(password: string) {
    await sharesStore.addLink({
      clientService,
      space: space(),
      resource: unref(target),
      options: {
        type: 'view',
        '@libre.graph.quickLink': false,
        displayName: websiteLinkName,
        ...(password && { password })
      }
    })
    await loadLinks()
    showMessage({ title: $gettext('Website published') })
  }

  function unpublish() {
    const options = {
      clientService,
      space: space(),
      resource: unref(target),
      linkShare: unref(link)
    }
    dispatchModal({
      title: $gettext('Unpublish website'),
      message: $gettext(
        'Nobody can open the website anymore. If you publish it again, it gets another address.'
      ),
      confirmText: $gettext('Unpublish'),
      showCancelAction: true,
      onConfirm: async () => {
        try {
          await sharesStore.deleteLink(options)
          await loadLinks()
          showMessage({ title: $gettext('Website unpublished') })
        } catch (error) {
          console.error(error)
          showErrorMessage({ title: $gettext('Failed to unpublish website'), errors: [error] })
        }
      }
    })
  }

  return {
    targets,
    scope,
    link,
    state,
    reload,
    url,
    showNavigation,
    showUpdated,
    hasComments,
    publish,
    unpublish
  }
}
