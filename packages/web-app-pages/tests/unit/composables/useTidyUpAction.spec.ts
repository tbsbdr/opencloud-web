import { mock } from 'vitest-mock-extended'
import { ref } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useModals } from '@opencloud-eu/web-pkg'
import { getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useAi } from '../../../src/composables/useAi'
import { useAiSettings } from '../../../src/composables/useAiSettings'
import { usePagesMode } from '../../../src/composables/usePagesMode'
import { useTidyUpAction } from '../../../src/composables/useTidyUpAction'

vi.mock('../../../src/composables/useAi')
vi.mock('../../../src/composables/useAiSettings')
vi.mock('../../../src/composables/usePagesMode')

const team = { id: 't', name: 'Team', driveType: 'project' } as SpaceResource
const share = { id: 's', driveType: 'share' } as SpaceResource
const folder = {
  name: 'Wiki',
  path: '/Wiki',
  isFolder: true,
  canUpload: () => true
} as unknown as Resource

describe('useTidyUpAction', () => {
  it.each([
    { name: 'a folder', options: {}, expected: true },
    { name: 'a folder in another view', options: { isPagesMode: false }, expected: false },
    { name: 'a file', options: { resource: { isFolder: false } }, expected: false },
    { name: 'a vault', options: { resource: { isInVault: true } }, expected: false },
    {
      name: 'a read-only folder',
      options: { resource: { canUpload: () => false } },
      expected: false
    },
    { name: 'a folder of a share', options: { space: share }, expected: false }
  ])('is there for $name: $expected', ({ options, expected }) => {
    const { action, actionOptions } = setup(options)
    expect(action.isVisible(actionOptions)).toBe(expected)
  })
  it('opens the dialog for the folder', () => {
    const { action, actionOptions } = setup()
    action.handler(actionOptions)
    const [{ title, customComponentAttrs }] = vi.mocked(useModals().dispatchModal).mock.calls[0]
    expect(title).toBe('Tidy up »Wiki«')
    expect(customComponentAttrs()).toEqual({ space: team, path: '/Wiki' })
  })
  it('asks for a service first', () => {
    const { action, actionOptions, openSettings } = setup({ isConfigured: false })
    action.handler(actionOptions)
    expect(openSettings).toHaveBeenCalledTimes(1)
    expect(useModals().dispatchModal).not.toHaveBeenCalled()
  })
})

function setup({
  isPagesMode = true,
  isConfigured = true,
  space = team,
  resource = {}
}: {
  isPagesMode?: boolean
  isConfigured?: boolean
  space?: SpaceResource
  resource?: Partial<Resource>
} = {}) {
  vi.mocked(usePagesMode).mockReturnValue({
    isPagesMode: ref(isPagesMode)
  } as unknown as ReturnType<typeof usePagesMode>)
  vi.mocked(useAi).mockReturnValue({
    isConfigured: ref(isConfigured),
    canRead: ({ isInVault }: Resource) => !isInVault
  } as unknown as ReturnType<typeof useAi>)
  const openSettings = vi.fn()
  vi.mocked(useAiSettings).mockReturnValue(mock<ReturnType<typeof useAiSettings>>({ openSettings }))
  let result: ReturnType<typeof useTidyUpAction>
  getComposableWrapper(() => {
    result = useTidyUpAction()
  })
  const actionOptions = { space, resources: [{ ...folder, ...resource } as Resource] }
  return { ...result, actionOptions, openSettings }
}
