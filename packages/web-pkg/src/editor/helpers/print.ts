import type { Editor } from '@tiptap/core'
import printEditorCss from '../styles/print-editor.css?raw'

export function printEditorContent(editor: Editor, title: string): void {
  printContent(editor.getHTML(), title)
}

/** Prints HTML in the look of the editor. Only for content that is safe, it does not get sanitized. */
export function printContent(html: string, title: string): void {
  const printWindow = window.open('', '_blank')

  if (!printWindow) {
    return
  }

  const { document } = printWindow

  document.title = title

  const style = document.createElement('style')
  style.textContent = `
    ${printEditorCss}
    body { padding: 20mm; }
    @media print { body { padding: 0; } }
  `

  const content = document.createElement('div')
  content.innerHTML = html

  document.head.append(style)
  document.body.append(content)
  document.close()

  function startPrint() {
    printWindow.focus()
    printWindow.print()
  }

  printWindow.addEventListener('afterprint', () => printWindow.close(), { once: true })

  if (document.readyState === 'complete') {
    startPrint()
    return
  }

  printWindow.addEventListener('load', startPrint, { once: true })
}
