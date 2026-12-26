import { type Editor, Extension as TipTapExtension, type Range } from '@tiptap/core'
import Suggestion, { exitSuggestion } from '@tiptap/suggestion'
import { escapeRegExp } from 'lodash-es'
import LinkSuggestionMenu from '../components/LinkSuggestionMenu.vue'
import { renderSuggestionMenu } from '../helpers/suggestionMenu'
import type { LinkSuggestion, TextEditorLinkSuggestionOptions } from '../types'
import { LinkSuggestionPluginKey } from './linkSuggestionKey'

export const linkTrigger = '[['
export const minLinkQueryLength = 2

// names can have spaces, so something has to tell that the user just goes on writing
const queryPattern = /^[^[\]]{0,60}$/

// the text can change while the target gets created, also through others
function findText({ state }: Editor, text: string, near: number): Range | null {
  let closest: Range | null = null
  state.doc.descendants((node, position) => {
    for (const { index } of node.isText
      ? node.text.matchAll(new RegExp(escapeRegExp(text), 'g'))
      : []) {
      const from = position + index
      if (!closest || Math.abs(from - near) < Math.abs(closest.from - near)) {
        closest = { from, to: from + text.length }
      }
    }
  })
  return closest
}

async function insertLink(editor: Editor, range: Range, { getLink }: LinkSuggestion) {
  const typed = editor.state.doc.textBetween(range.from, range.to)
  exitSuggestion(editor.view, LinkSuggestionPluginKey)
  const { linkSuggestions: storage } = editor.storage
  storage.pendingLinks++
  const link = await Promise.resolve(getLink()).finally(() => storage.pendingLinks--)
  const target = link && !editor.isDestroyed && findText(editor, typed, range.from)
  if (!target) {
    return
  }
  editor
    .chain()
    .insertContentAt(
      target,
      [
        { type: 'text', text: link.text, marks: [{ type: 'link', attrs: { href: link.href } }] },
        { type: 'text', text: ' ' }
      ],
      // who went on writing stays where they are
      { updateSelection: editor.state.selection.from === target.to }
    )
    .run()
}

declare module '@tiptap/core' {
  interface Storage {
    linkSuggestions: {
      /** links that wait for their target, the content isn't complete without them */
      pendingLinks: number
    }
  }
}

/** Typing [[ searches for something to link to. */
export const LinkSuggestions = TipTapExtension.create<TextEditorLinkSuggestionOptions>({
  name: 'linkSuggestions',

  addOptions() {
    return { getItems: () => Promise.resolve([]) }
  },

  addStorage() {
    return { pendingLinks: 0 }
  },

  addProseMirrorPlugins() {
    return [
      Suggestion<LinkSuggestion, LinkSuggestion>({
        editor: this.editor,
        pluginKey: LinkSuggestionPluginKey,
        char: linkTrigger,
        allowSpaces: true,
        allowedPrefixes: null,
        minQueryLength: minLinkQueryLength,
        debounce: 200,
        shouldShow: ({ editor, transaction }) =>
          transaction.docChanged ||
          transaction.selectionSet ||
          LinkSuggestionPluginKey.getState(editor.state)?.active === true,
        // brackets are nothing special in code
        allow: ({ state, range }) => {
          const { code, link } = state.schema.marks
          return (
            !!link &&
            !state.doc.resolve(range.from).parent.type.spec.code &&
            !(code && state.doc.rangeHasMark(range.from, range.to, code)) &&
            queryPattern.test(state.doc.textBetween(range.from, range.to).slice(linkTrigger.length))
          )
        },
        items: ({ query }) => this.options.getItems(query.trim()),
        command: ({ editor, range, props }) => {
          editor.commands.focus()
          insertLink(editor, range, props)
        },
        render: renderSuggestionMenu<LinkSuggestion>(LinkSuggestionMenu)
      })
    ]
  }
})
