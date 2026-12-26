<template>
  <aside
    ref="root"
    class="pages-publish"
    role="dialog"
    :aria-label="$gettext('Publish as website')"
    @keydown.esc.stop="$emit('close')"
  >
    <header class="pages-publish-head">
      <h2 v-text="$gettext('Publish as website')" />
      <button class="pages-publish-close" :aria-label="$gettext('Close')" @click="$emit('close')">
        <oc-icon name="close" size="small" />
      </button>
    </header>
    <p v-if="loading" v-text="$gettext('Loading …')" />
    <template v-else>
      <section>
        <h3 v-text="$gettext('Scope')" />
        <label v-if="isFolderPage" class="pages-radio">
          <input v-model="scope" type="radio" value="section" :disabled="!!link" />
          <span>
            <strong v-text="$gettext('This page and all subpages')" />
            <small v-text="$gettext('Visitors get the page tree as navigation')" />
          </span>
        </label>
        <label class="pages-radio">
          <input v-model="scope" type="radio" value="page" :disabled="!!link" />
          <span>
            <strong v-text="$gettext('Only this page')" />
            <small v-text="$gettext('A single page without navigation')" />
          </span>
        </label>
      </section>

      <section>
        <h3 v-text="$gettext('Address and access')" />
        <template v-if="link">
          <p class="pages-published">
            <oc-icon name="checkbox-circle" size="small" /> {{ $gettext('Published') }}
          </p>
          <code class="pages-url">{{ siteUrl }}</code>
          <small v-if="link.hasPassword" v-text="$gettext('Visitors need the password you set.')" />
        </template>
        <template v-else>
          <label class="pages-field">
            {{
              passwordRequired
                ? $gettext('Password (required by your organization)')
                : $gettext('Password (optional)')
            }}
            <input v-model="password" type="password" autocomplete="new-password" />
          </label>
        </template>
      </section>

      <section>
        <h3 v-text="$gettext('Appearance')" />
        <label class="pages-toggle">
          <input v-model="showNav" type="checkbox" :disabled="scope === 'page'" />
          {{ $gettext('Show page tree') }}
        </label>
        <label class="pages-toggle">
          <input v-model="showUpdated" type="checkbox" />
          {{ $gettext('Show last update') }}
        </label>
      </section>

      <section>
        <h3 v-text="$gettext('Preview')" />
        <div class="pages-preview">
          <div class="pages-preview-bar">{{ title }}</div>
          <div class="pages-preview-body">
            <span v-if="showNav && scope === 'section'" class="pages-preview-nav" />
            <span class="pages-preview-text" />
          </div>
        </div>
      </section>

      <footer class="pages-publish-actions">
        <template v-if="link">
          <a class="pages-btn" :href="siteUrl" target="_blank" rel="noopener">
            {{ $gettext('Open website') }}
          </a>
          <button class="pages-btn" @click="copy" v-text="$gettext('Copy link')" />
          <button class="pages-btn danger" @click="unpublish" v-text="$gettext('Unpublish')" />
        </template>
        <button
          v-else
          class="pages-btn primary"
          :disabled="passwordRequired && !password"
          @click="publish"
          v-text="$gettext('Publish')"
        />
      </footer>
    </template>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref, unref, useTemplateRef } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { LinkShare, Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useCapabilityStore, useClientService, useMessages } from '@opencloud-eu/web-pkg'
import { INDEX_FILE, dirname } from '../composables/pageTree'
import { useDialogFocus } from '../composables/dialogFocus'
import { useCopyLink } from '../composables/clipboard'

const props = defineProps<{ space: SpaceResource; resource: Resource; title: string }>()
useDialogFocus(useTemplateRef<HTMLElement>('root'))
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

<style scoped>
.pages-publish {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 480px;
  max-width: 100%;
  z-index: 20;
  overflow: auto;
  box-sizing: border-box;
  padding: 0 20px 20px;
  background: var(--oc-role-surface, #fff);
  border-inline-start: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  box-shadow: -12px 0 32px rgba(0, 0, 0, 0.12);
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.pages-publish-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  position: sticky;
  top: 0;
  background: inherit;
  padding-top: 16px;
}
.pages-publish-head h2 {
  font-size: 1.1rem;
  margin: 0;
}
.pages-publish-close {
  border: 0;
  background: transparent;
  cursor: pointer;
  width: 32px;
  height: 32px;
  color: inherit;
}
section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
h3 {
  font-size: 0.875rem;
  margin: 0;
  opacity: 0.8;
}
.pages-radio {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  border: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  border-radius: 12px;
  padding: 12px 16px;
  cursor: pointer;
}
.pages-radio span,
.pages-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.pages-field input {
  font: inherit;
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid var(--oc-role-outline, #70787c);
}
small {
  opacity: 0.75;
}
.pages-toggle {
  display: flex;
  gap: 8px;
  align-items: center;
}
.pages-published {
  display: flex;
  gap: 8px;
  align-items: center;
  margin: 0;
  font-weight: 600;
}
.pages-url {
  word-break: break-all;
  background: var(--oc-role-surface-container, #f6f8fa);
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 0.75rem;
}
.pages-preview {
  border: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  border-radius: 12px;
  overflow: hidden;
}
.pages-preview-bar {
  background: var(--oc-role-secondary, #20434f);
  color: var(--oc-role-primary, #e2baff);
  font-weight: 700;
  padding: 8px 12px;
  font-size: 0.875rem;
}
.pages-preview-body {
  display: flex;
  gap: 12px;
  padding: 12px;
  height: 70px;
}
.pages-preview-nav {
  width: 70px;
  border-radius: 8px;
  background: var(--oc-role-surface-container-high, #eef1f2);
}
.pages-preview-text {
  flex: 1;
  border-radius: 8px;
  background: repeating-linear-gradient(
    var(--oc-role-surface-container-high, #eef1f2) 0 8px,
    transparent 8px 16px
  );
}
.pages-publish-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: auto;
}
.pages-btn {
  border: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  background: transparent;
  border-radius: 8px;
  padding: 8px 16px;
  font: inherit;
  font-weight: 600;
  color: inherit;
  cursor: pointer;
  text-decoration: none;
}
.pages-btn.primary {
  background: var(--oc-role-primary, #e2baff);
  color: var(--oc-role-on-primary, #20434f);
  border-color: transparent;
}
.pages-btn.primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.pages-btn.danger {
  color: var(--oc-role-error, #ba1a1a);
}
</style>
