import { nextTick, unref } from 'vue'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { type AiSettings, AiServiceError, useAi } from '../../../src/composables/useAi'

const settings = {
  url: 'http://localhost:11434/v1/',
  model: 'llama3.2',
  key: '',
  autoOrganize: false
}
const createAnswer = (content: unknown) =>
  new Response(JSON.stringify({ choices: [{ message: { content } }] }))

describe('useAi', () => {
  const fetch = vi.fn()
  beforeEach(() => {
    localStorage.clear()
    fetch.mockReset().mockResolvedValue(createAnswer(' Hello '))
    vi.stubGlobal('fetch', fetch)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('asks the service of the user', async () => {
    expect(await setup({ settings }).chat('Translate', 'Hallo')).toBe('Hello')
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('http://localhost:11434/v1/chat/completions')
    expect(init.headers).not.toHaveProperty('Authorization')
    expect(JSON.parse(init.body)).toEqual({
      model: 'llama3.2',
      stream: false,
      messages: [
        { role: 'system', content: 'Translate' },
        { role: 'user', content: 'Hallo' }
      ]
    })
  })
  it('sends a key if there is one', async () => {
    await setup({ settings: { ...settings, key: 'test-key' } }).chat('a', 'b')
    expect(fetch.mock.calls[0][1].headers).toHaveProperty('Authorization', 'Bearer test-key')
  })
  it.each([
    { name: 'an error', response: new Response('', { status: 500 }) },
    { name: 'an empty answer', response: createAnswer(' ') },
    { name: 'something else', response: new Response('{}') }
  ])('throws for $name', async ({ response }) => {
    fetch.mockResolvedValue(response)
    await expect(setup({ settings }).chat('a', 'b')).rejects.toThrow()
  })
  it.each([
    { body: '{"error":{"message":"No such model"}}', expected: '404: No such model' },
    { body: '{"error":"No such model"}', expected: '404: No such model' },
    { body: '<html></html>', expected: '404: Not Found' }
  ])('tells why the service refused with $body', async ({ body, expected }) => {
    fetch.mockResolvedValue(new Response(body, { status: 404, statusText: 'Not Found' }))
    const answer = setup({ settings }).chat('a', 'b')
    await expect(answer).rejects.toThrow(new AiServiceError(expected))
  })
  it('keeps the settings of each account for itself', async () => {
    const own = setup({ userId: 'ada' })
    expect(unref(own.isConfigured)).toBe(false)
    own.settings.value = settings
    await nextTick()
    expect(unref(own.isConfigured)).toBe(true)
    expect(unref(setup({ userId: 'ada' }).isConfigured)).toBe(true)
    expect(unref(setup({ userId: 'bob' }).isConfigured)).toBe(false)
  })
  it.each([
    { name: 'a page', userId: 'ada', isInVault: false, expected: true },
    { name: 'a page in a vault', userId: 'ada', isInVault: true, expected: false },
    { name: 'a page without an account', userId: '', isInVault: false, expected: false }
  ])('can read $name: $expected', ({ userId, isInVault, expected }) => {
    expect(setup({ userId }).canRead({ isInVault })).toBe(expected)
  })
})

function setup({ settings, userId = 'ada' }: { settings?: AiSettings; userId?: string }) {
  if (settings) {
    localStorage.setItem(`oc_pagesAi_${userId}`, JSON.stringify(settings))
  }
  const mocks = defaultComponentMocks()
  let instance: ReturnType<typeof useAi>
  getComposableWrapper(
    () => {
      instance = useAi()
    },
    {
      mocks,
      provide: mocks,
      pluginOptions: { piniaOptions: { userState: { user: { id: userId } as any } } }
    }
  )
  return instance
}
