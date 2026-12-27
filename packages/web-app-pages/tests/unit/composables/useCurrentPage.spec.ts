import { nextTick, reactive, ref, unref } from 'vue'
import type { Resource } from '@opencloud-eu/web-client'
import { getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useCurrentPage } from '../../../src/composables/useCurrentPage'

const route = ref({ path: '/wiki', query: {} as Record<string, string> })
vi.mock('@opencloud-eu/web-pkg', async (importOriginal) => {
  const { computed } = await import('vue')
  return {
    ...(await importOriginal<any>()),
    useRoute: () => route,
    useRouteQuery: (name: string) => computed(() => route.value.query[name])
  }
})

const index = { fileId: 'index', name: '_index.ocnote', isFolder: false } as Resource
const note = { fileId: 'note', name: 'note.md', isFolder: false } as Resource

describe('useCurrentPage', () => {
  beforeEach(() => {
    route.value = { path: '/wiki', query: {} }
  })

  it('is the index file of the folder', () => {
    const { page } = getPage([note, index])
    expect(unref(page)).toEqual(index)
  })
  it('is the file of the route', () => {
    route.value.query = { pageId: 'note' }
    const { page } = getPage([note, index])
    expect(unref(page)).toEqual(note)
  })
  it('is empty for a file that is gone', () => {
    route.value.query = { pageId: 'gone' }
    const { page } = getPage([note, index])
    expect(unref(page)).toBeUndefined()
  })
  it('stays while the folder gets loaded again', async () => {
    const { page, state } = getPage([index])
    Object.assign(state, { resources: [], isLoading: true })
    await nextTick()
    expect(unref(page)).toEqual(index)

    state.isLoading = false
    await nextTick()
    expect(unref(page)).toBeUndefined()
  })
  it('goes when another folder gets loaded', async () => {
    const { page, state } = getPage([index])
    Object.assign(state, { resources: [], isLoading: true })
    route.value = { path: '/other', query: {} }
    await nextTick()
    expect(unref(page)).toBeUndefined()
  })
})

function getPage(resources: Resource[]) {
  const state = reactive({ resources, isLoading: false })
  let result: ReturnType<typeof useCurrentPage>
  getComposableWrapper(() => {
    result = useCurrentPage({
      resources: () => state.resources as Resource[],
      isLoading: () => state.isLoading
    })
  })
  return { ...result, state }
}
