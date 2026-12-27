import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useResourcesStore } from '@opencloud-eu/web-pkg'
import { getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { ref } from 'vue'
import { useConvertToPageAction } from '../../../src/composables/useConvertToPageAction'
import { usePagesMode } from '../../../src/composables/usePagesMode'

vi.mock('../../../src/composables/usePagesMode')

const file = { name: 'Plan.DOCX', path: '/Team/Plan.DOCX', canDownload: () => true } as Resource

describe('useConvertToPageAction', () => {
  it.each([
    { name: 'an Office file', options: {}, expected: true },
    { name: 'another format', options: { resource: { name: 'a.pdf' } }, expected: false },
    {
      name: 'a file that must not be downloaded',
      options: { resource: { canDownload: () => false } },
      expected: false
    },
    {
      name: 'a file of another folder',
      options: { resource: { path: '/a.DOCX' } },
      expected: false
    },
    { name: 'a folder the user can only read', options: { canUpload: false }, expected: false },
    { name: 'a space without pages', options: { canShowPages: false }, expected: false },
    { name: 'another view', options: { isPagesMode: false }, expected: false }
  ])('is offered for $name: $expected', ({ options, expected }) => {
    expect(isVisible(options)).toBe(expected)
  })
})

function isVisible({
  resource = {},
  canUpload = true,
  canShowPages = true,
  isPagesMode = true
}: {
  resource?: Partial<Resource>
  canUpload?: boolean
  canShowPages?: boolean
  isPagesMode?: boolean
}) {
  vi.mocked(usePagesMode).mockReturnValue({
    isPagesMode: ref(isPagesMode),
    canShowPages: () => canShowPages
  } as unknown as ReturnType<typeof usePagesMode>)
  let result: boolean
  getComposableWrapper(() => {
    useResourcesStore().currentFolder = {
      path: '/Team',
      canUpload: () => canUpload
    } as unknown as Resource
    const { action } = useConvertToPageAction()
    result = action.isVisible({
      space: {} as SpaceResource,
      resources: [{ ...file, ...resource } as Resource]
    })
  })
  return result
}
