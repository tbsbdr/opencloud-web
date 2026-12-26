import { unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { eventBus, useLoadingService, useMessages } from '@opencloud-eu/web-pkg'
import { supportedImageMimeTypes, type TextEditorInstance } from '@opencloud-eu/web-pkg/editor'
import { usePageFiles } from './usePageFiles'

type Editor = TextEditorInstance['editor']['value']

/** Bigger files need the upload of the files app, which shows the progress and can resume. */
const maxFileSize = 100 * 1024 * 1024

function hasFolder({ items }: DataTransfer) {
  return Array.from(items).some((item) => item.webkitGetAsEntry?.()?.isDirectory)
}

/**
 * Files dropped on the text of a page get stored next to it and show up as cards. What a page
 * can't take still goes to the drop zone of the folder.
 */
export function useFileDrop({
  space,
  folder,
  textEditor
}: {
  space: () => SpaceResource
  /** where the files get stored */
  folder: () => Resource
  textEditor: () => TextEditorInstance | null | undefined
}) {
  const { $gettext } = useGettext()
  const { showErrorMessage } = useMessages()
  const loadingService = useLoadingService()
  const { addFile } = usePageFiles()

  function getEditor({ target, dataTransfer }: DragEvent) {
    const editor = unref(textEditor()?.editor)
    const isFile = dataTransfer?.types.includes('Files')
    return isFile && editor?.isEditable && editor.view.dom.contains(target as Node) ? editor : null
  }

  function onDragOver(event: DragEvent) {
    if (!getEditor(event)?.schema.nodes.fileCard) {
      return
    }
    event.preventDefault()
    // the drop zone of the folder steps back
    event.stopPropagation()
    eventBus.publish('drag-out')
  }

  function onDrop(event: DragEvent) {
    const editor = getEditor(event)
    if (!editor) {
      return
    }
    // the editor takes images itself
    const files = Array.from(event.dataTransfer.files).filter(
      ({ type }) => !supportedImageMimeTypes.includes(type)
    )
    const canTakeFiles =
      !!editor.schema.nodes.fileCard &&
      !hasFolder(event.dataTransfer) &&
      files.every(({ size }) => size <= maxFileSize)
    if (files.length && !canTakeFiles) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    eventBus.publish('drag-out')
    if (files.length) {
      const point = editor.view.posAtCoords({ left: event.clientX, top: event.clientY })
      return loadingService.addTask(() =>
        insertFiles(editor, files, point?.pos ?? editor.state.selection.from)
      )
    }
  }

  async function insertFiles(droppedOn: Editor, files: File[], droppedAt: number) {
    // the page can change while the files get stored
    let position = droppedAt
    function followText({ transaction }: { transaction: Editor['state']['tr'] }) {
      position = transaction.mapping.map(position)
    }
    droppedOn.on('transaction', followText)

    const [targetSpace, targetFolder] = [space(), folder()]
    const added: Resource[] = []
    const errors: Error[] = []
    for (const file of files) {
      try {
        added.push(await addFile(targetSpace, targetFolder.path, file))
      } catch (error) {
        console.error(error)
        errors.push(error)
      }
    }
    droppedOn.off('transaction', followText)

    if (errors.length) {
      showErrorMessage({ title: $gettext('Not all files could be added'), errors })
    }
    // the reader may be on another page by now, the files are in the folder of this one
    if (added.length && !droppedOn.isDestroyed) {
      droppedOn.chain().focus().insertFileCards(added, position).run()
    }
  }

  return { onDragOver, onDrop }
}
