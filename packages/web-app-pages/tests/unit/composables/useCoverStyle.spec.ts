import { mock } from 'vitest-mock-extended'
import { unref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useCoverStyle } from '../../../src/composables/useCoverStyle'

describe('useCoverStyle', () => {
  it('shows the preview of a file without a cover', async () => {
    const file = mock<Resource>({ id: 'photo', isInVault: false })
    const { coverStyle, loadPreview } = setup({ file })
    await flushPromises()
    expect(loadPreview.mock.lastCall[0].resource.id).toBe('photo')
    expect(unref(coverStyle)).toEqual({ backgroundImage: 'url("blob:image")' })
  })
  it.each([
    { name: 'with a cover', cover: 'color:#cfe6f1', isInVault: false },
    { name: 'in a vault', cover: '', isInVault: true }
  ])('needs no preview of a file $name', async ({ cover, isInVault }) => {
    const { loadPreview } = setup({ cover, file: mock<Resource>({ isInVault }) })
    await flushPromises()
    expect(loadPreview).not.toHaveBeenCalled()
  })
})

function setup({ cover, file }: { cover?: string; file: Resource }) {
  const mocks = defaultComponentMocks()
  const loadPreview = vi.mocked(mocks.$previewService.loadPreview)
  loadPreview.mockResolvedValue('blob:image')
  let result: ReturnType<typeof useCoverStyle>
  getComposableWrapper(
    () => {
      result = useCoverStyle({
        space: () => mock<SpaceResource>(),
        cover: () => cover,
        file: () => file,
        dimensions: [400, 400]
      })
    },
    { mocks, provide: mocks }
  )
  return { ...result, loadPreview }
}
