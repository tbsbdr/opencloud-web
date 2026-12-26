<template>
  <side-panel :title="$gettext('Publish as website')" wide @close="$emit('close')">
    <p v-if="loading" v-text="$gettext('Loading …')" />
    <template v-else>
      <fieldset class="ext:m-0 ext:flex ext:flex-col ext:gap-3 ext:border-0 ext:p-0">
        <legend class="ext:mb-2 ext:text-sm ext:font-semibold" v-text="$gettext('Scope')" />
        <div v-for="o in scopes" :key="o.value">
          <oc-radio v-model="scope" :option="o.value" :label="o.label" :disabled="!!link" />
          <p
            class="ext:m-0 ext:ms-7 ext:text-sm ext:text-role-on-surface-variant"
            v-text="o.hint"
          />
        </div>
      </fieldset>

      <section class="ext:flex ext:flex-col ext:gap-2">
        <h3 class="ext:m-0 ext:text-sm ext:font-semibold" v-text="$gettext('Address and access')" />
        <template v-if="link">
          <p
            class="ext:m-0 ext:flex ext:items-center ext:gap-2 ext:font-semibold"
          >
            <oc-icon name="checkbox-circle" size="small" /> {{ $gettext('Published') }}
          </p>
          <code
            class="ext:rounded-lg ext:bg-role-surface-container ext:p-2 ext:text-sm ext:break-all"
            >{{ siteUrl }}</code
          >
          <p
            v-if="link.hasPassword"
            class="ext:m-0 ext:text-sm ext:text-role-on-surface-variant"
            v-text="$gettext('Visitors need the password you set.')"
          />
        </template>
        <oc-text-input
          v-else
          v-model="password"
          type="password"
          autocomplete="new-password"
          :label="$gettext('Password')"
          :required-mark="passwordRequired"
          :password-policy="passwordPolicy"
          :generate-password-method="generatePassword"
        />
      </section>

      <fieldset class="ext:m-0 ext:flex ext:flex-col ext:gap-2 ext:border-0 ext:p-0">
        <legend class="ext:mb-2 ext:text-sm ext:font-semibold" v-text="$gettext('Appearance')" />
        <oc-checkbox
          v-model="showNav"
          :label="$gettext('Show page tree')"
          :disabled="scope === 'page'"
        />
        <oc-checkbox v-model="showUpdated" :label="$gettext('Show last update')" />
      </fieldset>

      <section class="ext:flex ext:flex-col ext:gap-2" aria-hidden="true">
        <h3 class="ext:m-0 ext:text-sm ext:font-semibold" v-text="$gettext('Preview')" />
        <div class="ext:overflow-hidden ext:rounded-xl ext:border">
          <div
            class="ext:bg-role-chrome ext:px-3 ext:py-2 ext:text-sm ext:font-semibold ext:text-role-on-chrome"
          >
            {{ title }}
          </div>
          <div class="ext:flex ext:h-24 ext:gap-3 ext:p-3">
            <span
              v-if="showNav && scope === 'section'"
              class="ext:w-1/4 ext:rounded ext:bg-role-surface-container"
            />
            <span class="ext:flex-1 ext:rounded ext:bg-role-surface-container-high" />
          </div>
        </div>
      </section>

      <footer class="ext:mt-auto ext:flex ext:flex-wrap ext:gap-2">
        <template v-if="link">
          <oc-button type="a" :href="siteUrl" target="_blank">
            {{ $gettext('Open website') }}
          </oc-button>
          <oc-button @click="copy">{{ $gettext('Copy link') }}</oc-button>
          <oc-button @click="unpublish">{{ $gettext('Unpublish') }}</oc-button>
        </template>
        <oc-button v-else appearance="filled" :disabled="!canPublish" @click="publish">
          {{ $gettext('Publish') }}
        </oc-button>
      </footer>
    </template>
  </side-panel>
</template>

<script setup lang="ts">
import { computed, ref, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { LinkShare, Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  useCapabilityStore,
  useClientService,
  useMessages,
  usePasswordPolicyService
} from '@opencloud-eu/web-pkg'
import { INDEX_FILE, dirname } from '../composables/pageTree'
import { useCopyLink } from '../composables/clipboard'
import SidePanel from './SidePanel.vue'

const props = defineProps<{ space: SpaceResource; resource: Resource; title: string }>()
defineEmits<{ (e: 'close'): void }>()

const SITE_LINK_NAME = 'Pages website'
const { $gettext } = useGettext()
const clientService = useClientService()
const capabilityStore = useCapabilityStore()
const { showMessage, showErrorMessage } = useMessages()
const permissions = clientService.graphAuthenticated.permissions

const isFolderPage = props.resource.name === INDEX_FILE && dirname(props.resource.path) !== '/'
const scope = ref<'section' | 'page'>(
  isFolderPage || props.resource.path === `/${INDEX_FILE}` ? 'section' : 'page'
)
const password = ref('')
const showNav = ref(true)
const showUpdated = ref(true)
const loading = ref(true)
const link = ref<LinkShare | null>(null)
const target = ref<Resource | null>(null)
const passwordRequired = computed(
  () => !!capabilityStore.sharingPublicPasswordEnforcedFor?.read_only
)
// the same password rules as a link created in Files
const passwordPolicyService = usePasswordPolicyService()
const passwordPolicy = passwordPolicyService.getPolicy({
  enforcePassword: unref(passwordRequired)
})
function generatePassword() {
  return passwordPolicyService.generatePassword()
}
const canPublish = computed(() =>
  unref(password) || unref(passwordRequired) ? passwordPolicy.check(unref(password)) : true
)
const scopes = computed(() =>
  [
    isFolderPage && {
      value: 'section',
      label: $gettext('This page and all subpages'),
      hint: $gettext('Visitors get the page tree as navigation')
    },
    {
      value: 'page',
      label: $gettext('Only this page'),
      hint: $gettext('A single page without navigation')
    }
  ].filter(Boolean)
)

const siteUrl = computed(() => {
  const token = unref(link)?.webUrl.split('/').pop()
  const query = [
    `title=${encodeURIComponent(props.title)}`,
    !unref(showNav) && 'nav=0',
    !unref(showUpdated) && 'updated=0'
  ]
    .filter(Boolean)
    .join('&')
  return `${window.location.origin}/pages/site/${token}?${query}`
})

/** The page file, or its folder when publishing a section (space home = space root). */
function resolveTarget(): Promise<Resource> {
  if (unref(scope) === 'page') {
    return Promise.resolve(props.resource)
  }
  return clientService.webdav.getFileInfo(props.space, { path: dirname(props.resource.path) })
}

async function load() {
  loading.value = true
  try {
    // an existing site wins over the default scope
    const folder =
      props.resource.name === INDEX_FILE
        ? await clientService.webdav.getFileInfo(props.space, {
            path: dirname(props.resource.path)
          })
        : null
    const candidates = [
      ['section', folder],
      ['page', props.resource]
    ] as const
    for (const [s, candidate] of candidates) {
      if (!candidate) {
        continue
      }
      const { shares } = await permissions.listPermissions(props.space.id, candidate.id)
      const found = shares.find((x) => (x as LinkShare).displayName === SITE_LINK_NAME)
      if (found) {
        link.value = found as LinkShare
        target.value = candidate
        scope.value = s
        return
      }
    }
  } catch (e) {
    showErrorMessage({ title: $gettext('Sharing info could not be loaded'), errors: [e as Error] })
  } finally {
    loading.value = false
  }
}
load()

async function publish() {
  try {
    const t = await resolveTarget()
    link.value = await permissions.createLink(props.space.id, t.id, {
      type: 'view',
      displayName: SITE_LINK_NAME,
      ...(unref(password) && { password: unref(password) })
    })
    target.value = t
    showMessage({ title: $gettext('Website published') })
  } catch (e) {
    showErrorMessage({ title: $gettext('Website could not be published'), errors: [e as Error] })
  }
}
async function unpublish() {
  try {
    await permissions.deletePermission(props.space.id, unref(target)!.id, unref(link)!.id)
    link.value = null
  } catch (e) {
    showErrorMessage({ title: $gettext('Website could not be unpublished'), errors: [e as Error] })
  }
}
const copyLink = useCopyLink()
function copy() {
  return copyLink(unref(siteUrl))
}
</script>
