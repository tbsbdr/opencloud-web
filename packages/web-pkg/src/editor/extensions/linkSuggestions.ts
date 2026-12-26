import { Extension as TipTapExtension } from '@tiptap/core'
import Suggestion from '@tiptap/suggestion'
import LinkSuggestionMenu from '../components/LinkSuggestionMenu.vue'
import { renderSuggestionMenu } from '../helpers/suggestionMenu'
import type { LinkSuggestion, TextEditorLinkSuggestionOptions } from '../types'
import { LinkSuggestionPluginKey } from './linkSuggestionKey'

export const linkTrigger = '[['
export const minLinkQueryLength = 2

// names can have spaces, so something has to tell that the user just goes on writing
const queryPattern = /^[^[\]]{0,60}$/

/** Typing [[ searches for something to link to. */
export const LinkSuggestions = TipTapExtension.create<TextEditorLinkSuggestionOptions>({
  name: 'linkSuggestions',

  addOptions() {
    return { getItems: () => Promise.resolve([]) }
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
        command: ({ editor, range, props: { label, href } }) => {
          editor
            .chain()
            .focus()
            .insertContentAt(range, [
              { type: 'text', text: label, marks: [{ type: 'link', attrs: { href } }] },
              { type: 'text', text: ' ' }
            ])
            .run()
        },
        render: renderSuggestionMenu<LinkSuggestion>(LinkSuggestionMenu)
      })
    ]
  }
})
