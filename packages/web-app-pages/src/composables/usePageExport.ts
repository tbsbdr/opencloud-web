import { unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import { escape } from 'lodash-es'
import type { SpaceResource } from '@opencloud-eu/web-client'
import { triggerDownloadWithFilename, useMessages, useResourcesStore } from '@opencloud-eu/web-pkg'
import { removeCommentMarks } from '../helpers/comments'
import { getPageTitle, isIndexFile, isTextPageName } from '../helpers/pages'
import { useOpenPage } from './useOpenPage'

export type ExportFormat = 'print' | 'markdown' | 'word'

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  triggerDownloadWithFilename(url, name)
  // the browser needs it until the download started
  setTimeout(() => URL.revokeObjectURL(url))
}

/** Takes the open page out of the cloud, with what the user sees right now. */
export function usePageExport() {
  const { $gettext } = useGettext()
  const { showErrorMessage } = useMessages()
  const resourcesStore = useResourcesStore()
  const { openPage } = useOpenPage()

  /** The editor of the open page, undefined for a file that isn't a text. */
  function getTextEditor() {
    const { file, app } = unref(openPage) ?? {}
    return file && isTextPageName(file.name) && unref(app?.editor?.editor) ? app.editor : undefined
  }

  async function exportPage(space: SpaceResource, format: ExportFormat) {
    const textEditor = getTextEditor()
    const { file } = unref(openPage)
    const title = getPageTitle(space, isIndexFile(file) ? resourcesStore.currentFolder : file)
    const editor = unref(textEditor.editor)
    try {
      // only for those who export, all of these are big
      if (format === 'word') {
        const { htmlToDocx } = await import('../helpers/docx/htmlToDocx')
        return download(await htmlToDocx(title, editor.getHTML()), `${title}.docx`)
      }
      const { createMarkdownConverter, printContent } = await import('@opencloud-eu/web-pkg/editor')
      const isTitled =
        editor.state.doc.firstChild?.type.name === 'heading' &&
        editor.state.doc.firstChild.attrs.level === 1
      if (format === 'print') {
        const heading = isTitled ? '' : `<h1>${escape(title)}</h1>`
        return printContent(`${heading}${editor.getHTML()}`, title)
      }
      if (unref(textEditor.contentType) === 'markdown') {
        return download(new Blob([textEditor.getContent()]), `${title}.md`)
      }
      const { toMarkdown } = createMarkdownConverter(editor.options.extensions)
      const text = toMarkdown(JSON.parse(removeCommentMarks(textEditor.getContent())))
      const heading = isTitled ? '' : `# ${title}\n\n`
      return download(new Blob([`${heading}${text}\n`], { type: 'text/markdown' }), `${title}.md`)
    } catch (error) {
      console.error(error)
      showErrorMessage({ title: $gettext('Page could not be exported'), errors: [error] })
    }
  }

  return { getTextEditor, exportPage }
}
