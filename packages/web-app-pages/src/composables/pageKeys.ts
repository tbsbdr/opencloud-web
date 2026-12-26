import { unref, type Ref } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import { duplicateBlock, moveBlock, toggleHighlight } from './editorCommands'

interface Options {
  editor: Readonly<Ref<Editor | null>>
  body: Readonly<Ref<HTMLElement | null>>
  /** gets the key first, e.g. the open [[ link suggestions */
  suggest: () => { handleKey(e: KeyboardEvent): boolean } | null
  blockMenu: () => { open(pos: number, at: { top: number; left: number }): void } | null
  showShortcuts: () => void
}

/** Page shortcuts on top of the editor's own, and the block menu behind the drag handle. */
export function usePageKeys({ editor, body, suggest, blockMenu, showShortcuts }: Options) {
  function onKeydown(e: KeyboardEvent) {
    const ed = unref(editor)
    if (!ed || !(e.target as HTMLElement).closest('.ProseMirror')) {
      return
    }
    const mod = e.metaKey || e.ctrlKey
    const key = e.key.toLowerCase()
    const at = ed.state.selection.from
    const handled =
      suggest()?.handleKey(e) ||
      (mod && key === '/' && (showShortcuts(), true)) ||
      (mod && e.shiftKey && key === 'h' && toggleHighlight(ed)) ||
      (mod && !e.shiftKey && key === 'd' && (duplicateBlock(ed, at), true)) ||
      (e.altKey && e.shiftKey && key === 'arrowup' && moveBlock(ed, at, -1)) ||
      (e.altKey && e.shiftKey && key === 'arrowdown' && moveBlock(ed, at, 1))
    if (handled) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  // the editor's drag handle only drags; a click on it opens the block menu (Loop/Notion style)
  function onHandleClick(e: MouseEvent) {
    const handle = (e.target as HTMLElement).closest('.custom-drag-handle')
    const ed = unref(editor)
    const box = unref(body)?.getBoundingClientRect()
    if (!handle || !ed || !box) {
      return
    }
    const h = handle.getBoundingClientRect()
    const text = ed.view.dom.getBoundingClientRect()
    const hit = ed.view.posAtCoords({ left: text.left + 40, top: h.top + h.height / 2 })
    if (hit) {
      blockMenu()?.open(hit.pos, { top: h.bottom - box.top + 4, left: h.left - box.left })
    }
  }

  return { onKeydown, onHandleClick }
}
