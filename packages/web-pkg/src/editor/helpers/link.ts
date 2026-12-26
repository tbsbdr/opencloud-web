import { getMarkRange } from '@tiptap/core'
import type { CommandProps, Editor, Range } from '@tiptap/core'
import type { NodeType } from '@tiptap/pm/model'
import type { TextEditorState } from '../types'
import { setCursorBehind } from './cursor'

export interface RequestLinkPanelOptions {
  range?: Range
  linkRange?: Range | null
}

function findLinkRange(editor: Editor, position = editor.state.selection.from): Range | null {
  const linkType = editor.schema.marks.link
  if (!linkType) {
    return null
  }

  return getMarkRange(editor.state.doc.resolve(position), linkType) || null
}

function getLinkHref(editor: Editor, range: Range): string {
  const linkType = editor.schema.marks.link
  const node = editor.state.doc.nodeAt(range.from)
  const mark = node?.marks.find(({ type }) => type === linkType)
  return typeof mark?.attrs.href === 'string' ? mark.attrs.href : ''
}

/** Shows the link at the cursor as a block with `url` and `title`, the text around it stays. */
export function replaceLinkWithBlock(
  { state, tr, dispatch }: CommandProps,
  type: NodeType
): boolean {
  const linkType = state.schema.marks.link
  const range = linkType && getMarkRange(tr.selection.$from, linkType)
  if (!range) {
    return false
  }
  const url = linkType.isInSet(tr.doc.nodeAt(range.from).marks).attrs.href
  const text = tr.doc.textBetween(range.from, range.to)
  if (dispatch) {
    const isTitle = text !== url && !url.includes(`//${text}`)
    const block = type.create({ url, title: isTitle ? text : '' })
    tr.replaceRangeWith(range.from, range.to, block)
    tr.doc.descendants((node, position) => {
      if (node === block) {
        setCursorBehind(tr, state, position + block.nodeSize)
      }
      return node !== block
    })
  }
  return true
}

export function requestLinkPanel(
  editor: Editor,
  state: TextEditorState,
  options: RequestLinkPanelOptions = {}
): void {
  const selectionRange = options.range || {
    from: editor.state.selection.from,
    to: editor.state.selection.to
  }
  const linkRange =
    options.linkRange === undefined ? findLinkRange(editor, selectionRange.from) : options.linkRange
  const range = linkRange || selectionRange

  editor.commands.setTextSelection(range)
  state.linkPanel.value = {
    range,
    href: linkRange ? getLinkHref(editor, linkRange) : '',
    text: editor.state.doc.textBetween(range.from, range.to)
  }
}
