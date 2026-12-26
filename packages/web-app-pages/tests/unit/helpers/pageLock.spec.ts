import { holdPage, runUnlessOpen } from '../../../src/helpers/pageLock'

describe('pageLock', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('holds a page until it gets released', async () => {
    let held: Promise<void>
    const request = vi.fn((_name, _options, run) => (held = run()))
    vi.stubGlobal('navigator', { locks: { request } })
    const release = holdPage('a')
    const onReleased = vi.fn()
    held.then(onReleased)
    await Promise.resolve()
    expect(onReleased).not.toHaveBeenCalled()
    release()
    await held
    expect(onReleased).toHaveBeenCalledTimes(1)
  })
  it.each([
    { name: 'open somewhere', lock: null, expected: undefined },
    { name: 'open nowhere', lock: {}, expected: 1 }
  ])('runs for a page that is $name: $expected', async ({ lock, expected }) => {
    vi.stubGlobal('navigator', {
      locks: { request: (_n: any, _o: any, run: any) => Promise.resolve(run(lock)) }
    })
    expect(await runUnlessOpen('a', () => Promise.resolve(1))).toBe(expected)
  })
  it('works without locks', async () => {
    vi.stubGlobal('navigator', {})
    holdPage('a')()
    expect(await runUnlessOpen('a', () => Promise.resolve(1))).toBe(1)
  })
})
