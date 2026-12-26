import { mock } from 'vitest-mock-extended'
import { nextTick, reactive, unref } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useRenameResource } from '@opencloud-eu/web-pkg'
import { getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { usePageTitle } from '../../../src/composables/usePageTitle'

vi.mock('@opencloud-eu/web-pkg', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  useRenameResource: vi.fn()
}))

const space = mock<SpaceResource>({ name: 'Marketing' })

describe('usePageTitle', () => {
  it.each([
    { name: 'the file name', resource: {}, expected: 'Plan 1.2' },
    { name: 'the folder', resource: { name: 'v1.2', isFolder: true }, expected: 'v1.2' },
    { name: 'the space for its root', resource: { path: '/' }, expected: 'Marketing' }
  ])('is $name', ({ resource, expected }) => {
    expect(unref(setup({ resource }).title)).toBe(expected)
  })
  it.each([
    { name: 'keeps the format', input: 'New', expected: 'New.md' },
    { name: 'joins lines', input: 'New \n plan', expected: 'New plan.md' },
    { name: 'replaces what a file name can not have', input: 'a/b: c?', expected: 'a-b- c-.md' }
  ])('$name when renaming', async ({ input, expected }) => {
    const { title, rename, renameResource, page } = setup()
    title.value = input
    await rename()
    expect(renameResource).toHaveBeenCalledWith(space, page, expected)
  })
  it.each(['', '  ', 'Plan 1.2'])('goes back for "%s"', async (input) => {
    const { title, rename, renameResource } = setup()
    title.value = input
    await rename()
    expect(renameResource).not.toHaveBeenCalled()
    expect(unref(title)).toBe('Plan 1.2')
  })
  it('keeps the name if the text could not be saved', async () => {
    const { title, rename, renameResource } = setup({ isSaved: false })
    title.value = 'New'
    await rename()
    expect(renameResource).not.toHaveBeenCalled()
    expect(unref(title)).toBe('Plan 1.2')
  })
  it('can not be changed for a file that is locked', () => {
    expect(unref(setup({ resource: { locked: true } }).canRename)).toBe(false)
  })
  it('follows a rename from somewhere else', async () => {
    const { title, page } = setup()
    page.name = 'Other.md'
    await nextTick()
    expect(unref(title)).toBe('Other')
  })
})

function setup({
  resource = {},
  isSaved = true
}: { resource?: Partial<Resource>; isSaved?: boolean } = {}) {
  const renameResource = vi.fn()
  vi.mocked(useRenameResource).mockReturnValue({ renameResource })
  const page = reactive({
    name: 'Plan 1.2.md',
    extension: 'md',
    path: '/Plan 1.2.md',
    isFolder: false,
    canRename: () => true,
    ...resource
  }) as unknown as Resource
  let result: ReturnType<typeof usePageTitle>
  getComposableWrapper(() => {
    result = usePageTitle({
      space: () => space,
      resource: () => page,
      save: () => Promise.resolve(isSaved)
    })
  })
  return { ...result, renameResource, page }
}
