import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useMessages } from '@opencloud-eu/web-pkg'
import { AiServiceError } from '../../../src/composables/useAi'
import { useAiSettings } from '../../../src/composables/useAiSettings'

describe('useAiSettings', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows the reason of the service', () => {
    expect(getMessage(new AiServiceError('401: Unknown key')).desc).toBe('401: Unknown key')
  })
  it('explains what to check if the service can not be reached', () => {
    expect(getMessage(new TypeError('Failed to fetch')).desc).toContain('Check its address')
  })
})

function getMessage(error: Error) {
  const mocks = defaultComponentMocks()
  let message: { desc?: string }
  getComposableWrapper(
    () => {
      const { showAiError } = useAiSettings()
      showAiError(error)
      message = vi.mocked(useMessages().showErrorMessage).mock.calls[0][0]
    },
    { mocks, provide: mocks }
  )
  return message
}
