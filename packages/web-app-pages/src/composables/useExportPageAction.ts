import { useGettext } from 'vue3-gettext'
import type { FileAction, FileActionOptions } from '@opencloud-eu/web-pkg'
import { useIsOpenPage } from './useIsOpenPage'
import { type ExportFormat, usePageExport } from './usePageExport'

/** Prints or downloads the open page in other formats. */
export function useExportPageAction() {
  const { $gettext } = useGettext()
  const isOpenPage = useIsOpenPage()
  const { getTextEditor, exportPage } = usePageExport()

  function isVisible({ resources }: FileActionOptions) {
    return isOpenPage(resources) && !!getTextEditor()
  }
  function createChild(format: ExportFormat, icon: string, label: string): FileAction {
    return {
      name: `export-page-${format}`,
      icon,
      label: () => label,
      isVisible,
      handler: ({ space }) => exportPage(space, format)
    }
  }

  const action: FileAction = {
    name: 'export-page',
    icon: 'file-download',
    label: () => $gettext('Export page'),
    isVisible,
    handler: () => undefined,
    children: [
      createChild('print', 'printer', $gettext('Print or PDF')),
      createChild('word', 'file-word', $gettext('Word')),
      createChild('markdown', 'markdown', $gettext('Markdown'))
    ],
    class: 'oc-files-actions-export-page'
  }

  return { action }
}
