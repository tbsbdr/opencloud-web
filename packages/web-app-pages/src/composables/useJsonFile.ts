import { HttpError, SpaceResource } from '@opencloud-eu/web-client'
import { useClientService } from '@opencloud-eu/web-pkg'

const maxAttempts = 4

interface JsonFile<T> {
  space: SpaceResource
  path: string
  /** Has to throw for something it doesn't know, so nobody overwrites it. */
  parse: (content: string) => T
  /** what a missing file stands for */
  createEmpty: () => T
}

function isStatus(error: unknown, statusCode: number) {
  return error instanceof HttpError && error.statusCode === statusCode
}

/** Reads and changes small files that several people write to. */
export function useJsonFile() {
  const { webdav } = useClientService()

  /** The etag is empty as long as there is no file. */
  async function readJson<T>(
    { space, path, parse, createEmpty }: JsonFile<T>,
    { signal }: { signal?: AbortSignal } = {}
  ) {
    try {
      const { body, headers } = await webdav.getFileContents(space, { path }, { signal })
      return { data: parse(body), etag: headers.ETag as string }
    } catch (error) {
      if (isStatus(error, 404)) {
        return { data: createEmpty(), etag: '' }
      }
      throw error
    }
  }

  /**
   * Changes what is stored now, so the changes of others stay. `change` can get called more than
   * once. Resolves to what is stored afterwards.
   */
  async function changeJson<T>(file: JsonFile<T>, change: (data: T) => void) {
    const { space, path } = file
    for (let attempt = 1; ; attempt++) {
      const { data, etag } = await readJson(file)
      change(data)
      try {
        await webdav.putFileContents(space, {
          path,
          content: JSON.stringify(data),
          ...(etag ? { previousEntityTag: etag } : { overwrite: false })
        })
        return data
      } catch (error) {
        if (!isStatus(error, 412) || attempt === maxAttempts) {
          throw error
        }
      }
    }
  }

  return { readJson, changeJson }
}
