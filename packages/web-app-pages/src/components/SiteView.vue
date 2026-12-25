<template>
  <div class="site">
    <header class="site-head">
      <strong class="site-name">{{ siteName }}</strong>
    </header>
    <form v-if="needsPassword" class="site-password" @submit.prevent="unlock">
      <label>
        {{ $gettext('This website is protected. Password') }}
        <input v-model="passwordInput" type="password" autocomplete="current-password" />
      </label>
      <button type="submit" v-text="$gettext('Open')" />
      <p v-if="wrongPassword" role="alert" v-text="$gettext('Wrong password')" />
    </form>
    <div v-else class="site-body">
      <nav v-if="isSection && showNav" class="site-side" :aria-label="$gettext('Pages')">
        <router-link
          class="site-home"
          :class="{ active: current === `/${INDEX_FILE}` }"
          :to="{ name: 'pages-site', params: { token, item: '' }, query: $route.query }"
        >
          {{ $gettext('Overview') }}
        </router-link>
        <site-nav :token="token" folder="/" :current="current" :load="load" />
      </nav>
      <article class="site-article">
        <p v-if="error" role="alert">{{ error }}</p>
        <template v-else-if="content !== null">
          <h1 v-if="pageName">{{ pageName }}</h1>
          <p v-if="showUpdated && modified" class="site-meta">
            {{ $gettext('Updated %{date}', { date: modified }) }}
          </p>
          <TextEditorViewer
            :key="current"
            :content="content"
            :content-type="contentType"
            :aria-label="pageName"
          />
        </template>
      </article>
    </div>
    <footer class="site-foot" v-text="$gettext('Made with OpenCloud Pages')" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, unref, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import { useRoute } from '@opencloud-eu/web-pkg'
import { TextEditorViewer } from '@opencloud-eu/web-pkg/editor'
import {
  INDEX_FILE,
  contentTypeFor,
  isPageName,
  META_FILE,
  parseMeta,
  pageTitle,
  sortByOrder,
  emptyMeta,
  dirname
} from '../composables/pageTree'
import { SiteAuthError, usePublicSite } from '../composables/publicSite'
import SiteNav from './SiteNav.vue'

const { $gettext } = useGettext()
const route = useRoute()
const token = String(unref(route).params.token)
const storageKey = `pages-site-${token}`
const password = ref(sessionStorage.getItem(storageKey) || '')
const passwordInput = ref('')
const needsPassword = ref(false)
const wrongPassword = ref(false)
const site = usePublicSite(token, () => unref(password))

const showNav = computed(() => unref(route).query.nav !== '0')
const showUpdated = computed(() => unref(route).query.updated !== '0')
const isSection = ref(true)
const rootName = ref('')
const content = ref<string | null>(null)
const modified = ref('')
const error = ref('')
const item = computed(() => '/' + [unref(route).params.item].flat().filter(Boolean).join('/'))
const current = ref('/')

const siteName = computed(() => unref(rootName) || $gettext('Website'))
const pageName = computed(() => {
  const p = unref(current)
  if (!p.endsWith(INDEX_FILE)) {
    return pageTitle(p.split('/').pop() || unref(rootName))
  }
  const folder = dirname(p)
  return folder === '/' ? unref(rootName) : folder.split('/').pop()!
})

async function load(folder: string) {
  const [{ children }, meta] = await Promise.all([
    site.list(folder),
    site.text(`${folder === '/' ? '' : folder}/${META_FILE}`).then(parseMeta, () => emptyMeta())
  ])
  const visible = children.filter((e) => !e.name.startsWith('.') && e.name !== INDEX_FILE)
  return { items: sortByOrder(visible, meta.order), meta }
}

const contentType = ref<'tiptap-json' | 'markdown'>('tiptap-json')

async function render() {
  error.value = ''
  content.value = null
  try {
    const { self } = await site.list('/')
    needsPassword.value = false
    // a single published page: the link root is the file itself
    isSection.value = self.isFolder
    rootName.value = String(unref(route).query.title || '') || pageTitle(self.name)
    let path = unref(item)
    if (self.isFolder && !isPageName(path)) {
      path = `${path === '/' ? '' : path}/${INDEX_FILE}`
    }
    current.value = self.isFolder ? path : '/'
    contentType.value = contentTypeFor(self.isFolder ? path : self.name)
    const [text, info] = await Promise.all([
      site.text(self.isFolder ? path : '/'),
      site.list(self.isFolder ? path : '/').catch((): null => null)
    ])
    content.value = text
    modified.value = info?.self.modified ? new Date(info.self.modified).toLocaleDateString() : ''
  } catch (e) {
    if (e instanceof SiteAuthError) {
      wrongPassword.value = !!unref(password)
      needsPassword.value = true
      return
    }
    error.value = $gettext('This page could not be loaded.')
  }
}
watch(item, render, { immediate: true })

function unlock() {
  password.value = unref(passwordInput)
  sessionStorage.setItem(storageKey, unref(password))
  render()
}
</script>

<style scoped>
.site {
  /* a website, not an app screen: cover the OpenCloud chrome */
  position: fixed;
  inset: 0;
  z-index: 1000;
  /* always the light site theme, independent of the visitor's OpenCloud theme */
  color-scheme: light;
  --oc-role-on-surface: #191c1d;
  --oc-role-on-surface-variant: #40484c;
  --oc-role-surface: #ffffff;
  --oc-role-surface-container: #f6f8fa;
  --oc-role-outline-variant: #dbe4e8;
  display: flex;
  flex-direction: column;
  background: #fff;
  color: #191c1d;
  overflow: auto;
}
.site-head {
  background: #20434f;
  padding: 0 32px;
  min-height: 60px;
  display: flex;
  align-items: center;
}
.site-name {
  color: #e2baff;
  font-size: 20px;
}
.site-body {
  flex: 1;
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  padding: 32px;
  box-sizing: border-box;
  display: flex;
  gap: 40px;
}
.site-side {
  flex: none;
  width: 230px;
}
.site-article {
  flex: 1;
  min-width: 0;
  max-width: 720px;
}
/* same reading rhythm as the page editor; px because the public page's root font size is 14px */
.site-article :deep(.text-editor-content .ProseMirror) {
  padding: 0;
  font-size: 16px;
  line-height: 1.7;
}
.site-article :deep(.text-editor-content .ProseMirror p) {
  margin: 0 0 12px;
}
.site-article :deep(.text-editor-content .ProseMirror :is(h1, h2, h3, h4)) {
  line-height: 1.3;
  margin: 40px 0 12px;
}
.site-article :deep(.text-editor-content .ProseMirror h1) {
  font-size: 30px;
}
.site-article :deep(.text-editor-content .ProseMirror h2) {
  font-size: 24px;
}
.site-article :deep(.text-editor-content .ProseMirror h3) {
  font-size: 20px;
}
.site-article :deep(.ProseMirror),
.site-article :deep(.ProseMirror *),
.site-article h1 {
  color: #191c1d;
}
.site-home {
  display: block;
  padding: 8px 12px;
  border-radius: 8px;
  color: inherit;
  text-decoration: none;
  font-size: 14px;
}
.site-home.active {
  background: #eef3f5;
  color: #20434f;
  font-weight: 600;
}
.site-article h1 {
  font-size: 36px;
  line-height: 1.2;
  letter-spacing: -0.01em;
  margin: 0 0 8px;
}
.site-meta {
  font-size: 14px;
  color: #5b6468;
  margin: 0 0 32px;
}
.site-password {
  max-width: 420px;
  margin: 64px auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.site-password label {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.site-password input {
  font: inherit;
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid #70787c;
}
.site-password button {
  align-self: flex-start;
  font: inherit;
  font-weight: 600;
  border: 0;
  border-radius: 8px;
  padding: 8px 16px;
  background: #e2baff;
  color: #20434f;
  cursor: pointer;
}
.site-foot {
  border-top: 1px solid #eef1f2;
  padding: 16px;
  text-align: center;
  font-size: 12px;
  color: #5b6468;
}
</style>
