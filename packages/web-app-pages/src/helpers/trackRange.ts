import type { EditorAction } from '@opencloud-eu/web-pkg/editor'

export type Editor = Parameters<EditorAction['toolbarAction']>[0]

/**
 * Remembers a part of the text while the user and others go on writing, also when others write in
 * the same paragraph.
 */
export function trackRange(editor: Editor, { from, to }: { from: number; to: number }) {
  const { utils } = editor
  let start = utils.createMappablePosition(from)
  let end = utils.createMappablePosition(to)

  function update({ transaction }: { transaction: Editor['state']['tr'] }) {
    if (transaction.docChanged) {
      start = utils.getUpdatedPosition(start, transaction).position
      end = utils.getUpdatedPosition(end, transaction).position
    }
  }
  editor.on('transaction', update)

  return {
    /** Where the text is now, null if it is gone. */
    getRange: () =>
      !editor.isDestroyed && start.position < end.position
        ? { from: start.position, to: end.position }
        : null,
    stop: () => {
      editor.off('transaction', update)
    }
  }
}
