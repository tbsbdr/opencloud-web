import { nextTick, ref, unref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useWebsite, Website } from '../../../src/composables/useWebsite'

const mark = (type: string) => ({ type })
const note = (...marks: string[]) =>
  JSON.stringify({ type: 'doc', content: [{ type: 'text', text: 'a', marks: marks.map(mark) }] })

/** paths of folders end with a slash */
const wiki: Record<string, string> = {
  '/': '',
  '/_index.ocnote': note(),
  '/.pages.json': JSON.stringify({
    order: ['/b/', '/a ä.ocnote']
  }),
  '/a ä.ocnote': note('bold', 'comment'),
  '/table.xlsx': '',
  '/b/': '',
  '/b/c.md': '# c',
  '/b/empty/': ''
}

describe('useWebsite', () => {
  beforeEach(() => sessionStorage.clear())
  afterEach(() => vi.unstubAllGlobals())

  it('shows the page of a folder', async () => {
    const { website } = await setup({ path: '/' })
    expect(unref(website.state)).toBe('ready')
    expect(unref(website.hasNavigation)).toBe(true)
    expect(unref(website.page)).toMatchObject({ path: '/', name: '', content: note() })
  })
  it('shows a page without its comments', async () => {
    const { website } = await setup({ path: '/a ä.ocnote' })
    expect(unref(website.page)).toMatchObject({
      name: 'a ä',
      content: note('bold'),
      contentType: 'tiptap-json'
    })
  })
  it('shows Markdown, and a folder without a page as an empty one', async () => {
    const { website, path } = await setup({ path: '/b/c.md' })
    expect(unref(website.page)).toMatchObject({ content: '# c', contentType: 'markdown' })
    path.value = '/b/empty'
    await flushPromises()
    expect(unref(website.page)).toMatchObject({ name: 'empty', content: '' })
  })
  it('shows a single page without navigation', async () => {
    const { website } = await setup({
      files: { '/a.ocnote': note('comment') },
      isFile: true
    })
    expect(unref(website.hasNavigation)).toBe(false)
    expect(unref(website.page)).toMatchObject({ path: '/', name: 'a', content: note() })
  })
  it('leaves the title of a single page of a folder to the website', async () => {
    const { website } = await setup({ files: { '/_index.ocnote': note() }, isFile: true })
    expect(unref(website.page).name).toBe('')
  })
  it('opens a folder that is called like a page', async () => {
    const { website } = await setup({
      path: '/notes.md',
      files: { '/': '', '/notes.md/': '', '/notes.md/_index.md': '# a' }
    })
    expect(unref(website.page)).toMatchObject({ name: 'notes.md', content: '# a' })
  })
  it('lists the pages in their order, but no other files', async () => {
    const { website } = await setup()
    const pages = await website.loadFolder('/')
    expect(pages.map(({ path }) => path)).toEqual(['/b', '/a ä.ocnote'])
  })
  it('finds the icons in the pages, also those of folders', async () => {
    const withIcon = (icon: string) => JSON.stringify({ type: 'doc', properties: { icon } })
    const { website } = await setup({
      files: {
        '/': '',
        '/a.ocnote': withIcon('🚀'),
        '/b/': '',
        '/b/_index.ocnote': withIcon('🌍'),
        '/c/': '',
        '/d.md': '# d'
      }
    })
    const pages = await website.loadFolder('/')
    const icons = await Promise.all(pages.map((page) => website.loadIcon(page)))
    expect(Object.fromEntries(pages.map(({ path }, index) => [path, icons[index]]))).toEqual({
      '/a.ocnote': '🚀',
      '/b': '🌍',
      '/c': undefined,
      '/d.md': undefined
    })
  })
  it('asks for every folder only once', async () => {
    const { website, fetch } = await setup()
    await website.loadFolder('/')
    await website.loadFolder('/')
    expect(fetch.mock.calls.filter(([, init]) => init.method === 'PROPFIND')).toHaveLength(1)
  })
  it('shows the page that was opened last, even if the one before takes longer', async () => {
    const { website, path, fetch } = await setup()
    const answer = fetch.getMockImplementation()
    let release: () => void
    fetch.mockImplementationOnce(
      (...args) => new Promise((resolve) => (release = () => resolve(answer(...args))))
    )
    path.value = '/a ä.ocnote'
    await nextTick()
    path.value = '/b/c.md'
    await flushPromises()
    release()
    await flushPromises()
    expect(unref(website.page).name).toBe('c')
  })
  it('tells when a page is gone', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { website } = await setup({ path: '/gone.md' })
    expect(unref(website.state)).toBe('failed')
  })
  it('asks again if the stored password got changed', async () => {
    sessionStorage.setItem('oc.pages.website.token', 'old')
    const { website } = await setup({ password: 'new' })
    expect(unref(website.state)).toBe('locked')
    expect(unref(website.isPasswordWrong)).toBe(false)
    expect(sessionStorage).toHaveLength(0)
  })
  it('stores no password it could not check', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { website, fetch } = await setup({ password: 'right' })
    fetch.mockRejectedValue(new Error())
    await website.unlock('right')
    expect(unref(website.state)).toBe('failed')
    expect(sessionStorage).toHaveLength(0)
  })
  it('asks for the password and keeps the right one for the session', async () => {
    const { website, fetch } = await setup({ password: 'pässwörd €' })
    expect(unref(website.state)).toBe('locked')
    expect(unref(website.isPasswordWrong)).toBe(false)
    const attempt = website.unlock('wrong')
    expect(unref(website.state)).toBe('locked')
    await attempt
    expect(unref(website.state)).toBe('locked')
    expect(unref(website.isPasswordWrong)).toBe(true)
    expect(sessionStorage).toHaveLength(0)
    await website.unlock('pässwörd €')
    expect(unref(website.state)).toBe('ready')
    expect(sessionStorage).toHaveLength(1)
    // never with the session of a signed in user
    expect(fetch.mock.calls.every(([, init]) => init.credentials === 'omit')).toBe(true)
  })
})

function toBasicAuth(password: string) {
  return `Basic ${Buffer.from(`public:${password}`, 'utf-8').toString('base64')}`
}

function toXml(path: string, { isFolder = path.endsWith('/'), fileId = path } = {}) {
  const href = `/dav/public-files/token${path.split('/').map(encodeURIComponent).join('/')}`
  return `<d:response><d:href>${href}</d:href><d:propstat><d:prop>
    <d:resourcetype>${isFolder ? '<d:collection/>' : ''}</d:resourcetype>
    <oc:fileid>${fileId}</oc:fileid>
    <d:getlastmodified>Fri, 02 Jan 2026 10:00:00 GMT</d:getlastmodified>
  </d:prop></d:propstat></d:response>`
}

async function setup({
  path: initialPath = '/',
  files = wiki,
  isFile = false,
  password = ''
}: { path?: string; files?: Record<string, string>; isFile?: boolean; password?: string } = {}) {
  const fetch = vi.fn((url: string, init: RequestInit): Promise<Response> => {
    const headers = init.headers as Record<string, string>
    if (password && headers.Authorization !== toBasicAuth(password)) {
      return Promise.resolve(new Response('', { status: 401 }))
    }
    const path = decodeURIComponent(url.split('/public-files/token')[1]) || '/'
    if (init.method !== 'PROPFIND') {
      return Promise.resolve(new Response(files[path], { status: path in files ? 200 : 404 }))
    }
    const folder = path.endsWith('/') ? path : `${path}/`
    const children = Object.keys(files).filter(
      (key) => key !== folder && key.startsWith(folder) && !/\/./.test(key.slice(folder.length))
    )
    const xml = [
      // the server knows nothing about the folder around a single file
      toXml(folder, { isFolder: true, fileId: isFile ? '' : folder }),
      ...children.map((key) => toXml(key))
    ]
    return Promise.resolve(
      new Response(
        `<d:multistatus xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">${xml.join('')}</d:multistatus>`,
        { status: 207 }
      )
    )
  })
  vi.stubGlobal('fetch', fetch)
  const path = ref(initialPath)
  let website: Website
  getComposableWrapper(
    () => {
      website = useWebsite({ token: 'token', path: () => unref(path) })
    },
    { pluginOptions: { piniaOptions: { configState: { server: 'https://cloud.test/' } } } }
  )
  await flushPromises()
  return { website, path, fetch }
}
