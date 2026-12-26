import { shallowRef, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import { useAuthStore, useClientService, useGetResourceContext } from '../../composables'
import { readCellRange, type SheetRange } from '../helpers/office/cellRange'
import { openWorkbook, type Workbook } from '../helpers/office/xlsxWorkbook'

/** The workbook has to be loaded as a whole. */
const maxSize = 20 * 1024 * 1024

/** Loads cells of an Excel file to show them inside a note. */
export function useCellPreview() {
  const { current: locale } = useGettext()
  const { webdav } = useClientService()
  const authStore = useAuthStore()
  const { getResourceContext } = useGetResourceContext()

  const cells = shallowRef<Awaited<ReturnType<typeof readCellRange>> | null>(null)
  const hasFailed = shallowRef(false)

  // another range of the same file needs no further request
  let workbook: Promise<Workbook> | null = null
  async function loadWorkbook(fileId: string) {
    const { space, path, resource } = await getResourceContext(fileId)
    if (Number(resource.size) > maxSize) {
      throw new Error('The file is too big for a preview')
    }
    const { body } = await webdav.getFileContents(space, { path }, { responseType: 'arraybuffer' })
    return openWorkbook(body as ArrayBuffer, locale)
  }

  let request = 0
  /** `range` is null if the note has something that is none. */
  async function load(fileId: string, range: SheetRange | null) {
    const ownRequest = ++request
    // a public link only knows its own files, and those by their path
    hasFailed.value = !range || !authStore.userContextReady
    if (unref(hasFailed)) {
      return
    }
    try {
      workbook ??= loadWorkbook(fileId)
      const result = await readCellRange(await workbook, range)
      if (ownRequest === request) {
        cells.value = result
      }
    } catch (error) {
      console.error(error)
      workbook = null
      if (ownRequest === request) {
        hasFailed.value = true
      }
    }
  }

  return { cells, hasFailed, load }
}
