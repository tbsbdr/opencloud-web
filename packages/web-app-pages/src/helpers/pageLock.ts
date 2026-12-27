// Tells the tabs of a browser which pages are open in one of them. Nothing gets locked where the
// browser has no locks, e.g. without HTTPS.

const getLockName = (fileId: string) => `oc-pages-open:${fileId}`

/** Marks a page as open until what this returns gets called. */
export function holdPage(fileId: string) {
  let release: () => void
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  navigator.locks
    ?.request(getLockName(fileId), { mode: 'shared' }, () => released)
    .catch(console.error)
  return release
}

/** Runs something with a page that is open nowhere, resolves to undefined if it is. */
export function runUnlessOpen<T>(fileId: string, run: () => Promise<T>): Promise<T | undefined> {
  if (!navigator.locks) {
    return run()
  }
  return navigator.locks.request(getLockName(fileId), { ifAvailable: true }, (lock) =>
    lock ? run() : undefined
  )
}

/** Whether another tab opened a page while `runUnlessOpen` is at work with it. */
export async function isOpening(fileId: string) {
  const { pending } = (await navigator.locks?.query()) ?? {}
  return pending?.some(({ name }) => name === getLockName(fileId)) ?? false
}
