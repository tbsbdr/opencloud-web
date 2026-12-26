import { computed, ref, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import type { Resource } from '@opencloud-eu/web-client'
import { useLoadingService, useMessages } from '@opencloud-eu/web-pkg'
import type { EditorAction, TextEditorInstance } from '@opencloud-eu/web-pkg/editor'
import { type AiTask, getInstructions } from '../helpers/aiTasks'
import { removeCommentMarks } from '../helpers/comments'
import type { NoteContent } from '../helpers/noteContent'
import { type Editor, trackRange } from '../helpers/trackRange'
import { useAi } from './useAi'
import { useAiSettings } from './useAiSettings'

// what survives the way to Markdown and back
const markdownNodes = [
  'text',
  'paragraph',
  'heading',
  'blockquote',
  'codeBlock',
  'bulletList',
  'orderedList',
  'listItem',
  'taskList',
  'taskItem',
  'hardBreak',
  'horizontalRule',
  'image'
]
// no comments, they need the text they are about
const markdownMarks = ['bold', 'italic', 'strike', 'underline', 'code', 'link']
function canReplace({ content }: ReturnType<Editor['state']['doc']['slice']>) {
  let isPossible = true
  content.descendants(({ type, marks, attrs }) => {
    const { textAlign, width, height } = attrs
    isPossible &&=
      markdownNodes.includes(type.name) &&
      marks.every((mark) => markdownMarks.includes(mark.type.name)) &&
      (!textAlign || textAlign === 'left') &&
      !width &&
      !height
  })
  return isPossible
}

function mapImages(node: NoteContent, map: (src: string) => string): NoteContent {
  const { type, attrs, content } = node
  return {
    ...node,
    ...(type === 'image' && { attrs: { ...attrs, src: map(`${attrs?.src ?? ''}`) } }),
    ...(content && { content: content.map((child) => mapImages(child, map)) })
  }
}

/** Pasted images are in the text itself, the service gets a short name instead. */
function hideImages(doc: NoteContent) {
  const images: string[] = []
  const getName = (index: number) => `pasted-image-${index + 1}`
  return {
    doc: mapImages(doc, (src) => (src.startsWith('data:') ? getName(images.push(src) - 1) : src)),
    restore(answer: NoteContent) {
      const missing = new Set(images.keys())
      const content = mapImages(answer, (src) => {
        const index = images.findIndex((_image, number) => getName(number) === src)
        missing.delete(index)
        return images[index] ?? src
      }).content
      return { content: content ?? [], hasAllImages: !missing.size }
    }
  }
}

/**
 * AI for the text of the open page. A new wording or a translation takes the place of the text, a
 * summary or continuation goes below it. One step back undoes it.
 */
export function useTextAi({
  resource,
  textEditor
}: {
  /** the file, or the folder as long as its page doesn't exist */
  resource: () => Resource | undefined
  textEditor: () => TextEditorInstance | null | undefined
}) {
  const { $gettext, current: locale } = useGettext()
  const loadingService = useLoadingService()
  const { showMessage } = useMessages()
  const { openSettings, showAiError } = useAiSettings()
  const { isConfigured, canRead, chat } = useAi()

  const isAvailable = computed(
    () => !!resource() && canRead(resource()) && !!textEditor() && !unref(textEditor().readonly)
  )
  const isRunning = ref(false)

  /** Resolves to the content of the answer, or to null if there is none. */
  async function ask(editor: Editor, task: AiTask, doc: NoteContent, language?: string) {
    if (!unref(isConfigured)) {
      openSettings()
      return null
    }
    isRunning.value = true
    try {
      const { createMarkdownConverter } = await import('@opencloud-eu/web-pkg/editor')
      const { toMarkdown, fromMarkdown } = createMarkdownConverter(editor.options.extensions)
      const images = hideImages(JSON.parse(removeCommentMarks(JSON.stringify(doc))))
      const text = toMarkdown(images.doc).trim()
      if (!text) {
        showMessage({ title: $gettext('There is no text the AI could work with') })
        return null
      }
      // the progress bar shows that the answer is on its way
      const answer = await loadingService.addTask(() => chat(getInstructions(task, language), text))
      return images.restore(fromMarkdown(answer) as NoteContent)
    } catch (error) {
      showAiError(error)
      return null
    } finally {
      isRunning.value = false
    }
  }

  async function runOnSelection(editor: Editor, task: AiTask, language?: string) {
    const { doc, selection } = editor.state
    if (selection.empty || unref(isRunning)) {
      return
    }
    const original = doc.slice(selection.from, selection.to)
    const { $from, $to } = selection
    const { parent } = $from
    // a part of a heading or of a list item must not come back as another one
    const isInline = $from.sameParent($to) && parent.inlineContent && !parent.type.spec.code
    const selected = isInline
      ? {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: parent.cut($from.parentOffset, $to.parentOffset).content.toJSON()
            }
          ]
        }
      : doc.cut(selection.from, selection.to).toJSON()
    // the user and others can go on writing until the answer is there
    const target = trackRange(editor, selection)
    const answer = await ask(editor, task, selected as NoteContent, language)
    target.stop()
    const range = target.getRange()
    if (!answer?.content.length || !range) {
      return
    }
    const { content, hasAllImages } = answer
    const { doc: newDoc } = editor.state
    const isUnchanged = newDoc.slice(range.from, range.to).eq(original)
    const isPart = isInline && content.length === 1 && content[0].type === 'paragraph'
    const isReplacing =
      (task === 'rewrite' || task === 'translate') &&
      isUnchanged &&
      hasAllImages &&
      canReplace(original) &&
      (isPart || !isInline)
    if (isReplacing) {
      const newContent = isPart ? (content[0].content ?? []) : content
      editor.chain().focus().insertContentAt(range, newContent).run()
      return
    }
    const $end = newDoc.resolve(range.to)
    const position = $end.depth ? $end.after(1) : range.to
    editor.chain().focus().insertContentAt(position, content).run()
  }

  async function runOnPage(task: 'summarize' | 'continue') {
    const editor = unref(textEditor()?.editor)
    if (!editor || unref(isRunning)) {
      return
    }
    const answer = await ask(editor, task, editor.getJSON() as NoteContent)
    if (!answer?.content.length || editor.isDestroyed) {
      return
    }
    const { content } = answer
    if (task === 'continue') {
      editor.chain().focus().insertContentAt(editor.state.doc.content.size, content).run()
      return
    }
    // Markdown knows no boxes
    const type = editor.schema.nodes.callout ? 'callout' : 'blockquote'
    // the metadata of a Markdown file has to stay first
    const { firstChild } = editor.state.doc
    const position = firstChild?.type.name === 'frontmatter' ? firstChild.nodeSize : 0
    editor.chain().focus().insertContentAt(position, { type, content }).run()
  }

  function createAction(task: AiTask, title: string, icon: string, language?: string) {
    return {
      id: `ai-${task}${language ? `-${language}` : ''}`,
      title,
      icon,
      // there is only one of this icon
      iconFillType: icon === 'translate' ? 'none' : 'line',
      isEnabled: () => !unref(isRunning),
      toolbarAction: (editor) => runOnSelection(editor, task, language)
    } satisfies EditorAction
  }

  // English is there anyway
  const [languageCode] = locale.split('_')
  const ownLanguage = {
    name: new Intl.DisplayNames(['en'], { type: 'language' }).of(languageCode),
    label: new Intl.DisplayNames([languageCode], { type: 'language' }).of(languageCode)
  }
  const translations = [
    createAction('translate', $gettext('Translate into English'), 'translate', 'English'),
    ...(languageCode === 'en'
      ? []
      : [
          createAction(
            'translate',
            $gettext('Translate into %{language}', { language: ownLanguage.label }),
            'translate',
            ownLanguage.name
          )
        ])
  ]
  /** For the menus of selected text and of blocks. */
  const action: EditorAction = {
    id: 'ai',
    title: $gettext('AI'),
    icon: 'sparkling',
    iconFillType: 'line',
    childActions: [
      createAction('summarize', $gettext('Summarize'), 'file-list'),
      createAction('rewrite', $gettext('Rewrite'), 'quill-pen'),
      ...translations,
      createAction('continue', $gettext('Continue writing'), 'edit-2')
    ]
  }
  const actions = computed(() => (unref(isAvailable) ? [action] : []))

  return { isAvailable, actions, runOnPage }
}

export type TextAi = ReturnType<typeof useTextAi>
