import type { Extension } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import StarterKit from '@tiptap/starter-kit'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import Image from '@tiptap/extension-image'
import FindAndReplace from '@tiptap/extension-find-and-replace'
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import TextAlign from '@tiptap/extension-text-align'
import {
  BackgroundColor,
  Color,
  FontFamily,
  FontSize,
  LineHeight,
  TextStyle
} from '@tiptap/extension-text-style'
import { useGettext } from 'vue3-gettext'
import { EditorAction, EditorActionGroup, useEditorActions } from '../useEditorActions'
import { TextEditorState } from '../../types'
import {
  createCodeBlockLowlight,
  createLinkExtension,
  createTableOfContentsExtension,
  imageFileHandlerExtension,
  LayoutBlocks,
  Details,
  DateChip,
  MediaBlocks,
  type CalloutVariant
} from '../../extensions'
import { ContentTypeStrategy, ExtensionsOptions } from './types'

export const useStrategyTiptapJson = (editorState: TextEditorState): ContentTypeStrategy => {
  const { $gettext } = useGettext()

  const editorContentType = () => {
    return 'json'
  }

  const serialize = (doc: ProseMirrorNode): string => {
    return JSON.stringify(doc.toJSON())
  }

  const deserialize = (content: string): string => {
    return JSON.parse(content)
  }

  const extensions = (options?: ExtensionsOptions): Extension[] => {
    return [
      StarterKit.configure({
        link: false,
        codeBlock: false,
        undoRedo: options?.yjs ? false : undefined
      }),
      createCodeBlockLowlight(),
      createLinkExtension(),
      Image.configure({
        inline: false,
        allowBase64: true,
        resize: {
          enabled: true,
          minWidth: 50,
          minHeight: 50,
          alwaysPreserveAspectRatio: true
        }
      }),
      imageFileHandlerExtension(),
      Table.configure({ resizable: false }),
      TableRow,
      TableCell,
      TableHeader,
      TaskList,
      TaskItem.configure({ nested: true }),
      TextAlign.configure({
        types: ['heading', 'paragraph']
      }),
      FontFamily,
      TextStyle,
      Subscript,
      Superscript,
      Color,
      BackgroundColor,
      FontSize,
      LineHeight,
      FindAndReplace,
      createTableOfContentsExtension(editorState),
      ...LayoutBlocks.filter((e) => e !== Details),
      Details.configure({ toggleLabel: $gettext('Toggle section') }),
      DateChip.configure({ label: $gettext('Date') }),
      ...MediaBlocks
    ]
  }

  const callout = (variant: CalloutVariant, title: string, icon: string): EditorAction => ({
    id: `callout-${variant}`,
    title,
    description: $gettext('Highlighted box'),
    icon,
    keywords: ['callout', 'box', 'note', variant],
    toolbarAction: (editor) => editor.chain().focus().setCallout(variant).run(),
    slashCommandAction: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).setCallout(variant).run()
    },
    showInToolbar: false
  })
  const date = (): EditorAction => ({
    id: 'date',
    title: $gettext('Date'),
    description: $gettext("A date, shown in each reader's format"),
    icon: 'calendar-line',
    keywords: ['date', 'today', 'calendar', 'due'],
    toolbarAction: (editor) => editor.chain().focus().insertDate().run(),
    slashCommandAction: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).insertDate().run()
    },
    showInToolbar: false
  })
  const layoutActions = (): EditorAction[] => [
    callout('info', $gettext('Info box'), 'information-line'),
    callout('warning', $gettext('Warning box'), 'error-warning-line'),
    callout('success', $gettext('Success box'), 'checkbox-circle-line'),
    {
      id: 'details',
      title: $gettext('Collapsible section'),
      description: $gettext('Title with content that folds away'),
      icon: 'arrow-right-s-line',
      keywords: ['toggle', 'details', 'collapse', 'accordion'],
      toolbarAction: (editor) => editor.chain().focus().insertDetails().run(),
      slashCommandAction: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).insertDetails().run()
      },
      showInToolbar: false
    },
    ...[2, 3].map((count): EditorAction => ({
      id: `columns-${count}`,
      title: $gettext('%{count} columns', { count: String(count) }),
      description: $gettext('Side by side blocks'),
      icon: 'layout-column-line',
      keywords: ['columns', 'layout', 'grid'],
      toolbarAction: (editor) => editor.chain().focus().insertColumns(count).run(),
      slashCommandAction: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).insertColumns(count).run()
      },
      showInToolbar: false
    }))
  ]

  const {
    undo,
    redo,
    zoomMenu,
    print,
    fontSize,
    lineHeight,
    backgroundColor,
    textColor,
    bold,
    italic,
    underline,
    strikethrough,
    codeInline,
    subscript,
    superscript,
    heading,
    heading1,
    heading2,
    heading3,
    heading4,
    bulletList,
    orderedList,
    taskList,
    blockquote,
    codeBlock,
    textAlign,
    alignLeft,
    alignCenter,
    alignRight,
    alignJustify,
    horizontalRule,
    link,
    menuEmoji,
    image,
    menuSearchAndReplace,
    imageUrl,
    imageUpload,
    imageCloud,
    createTable,
    addRowBefore,
    addRowAfter,
    deleteRow,
    addColumnBefore,
    addColumnAfter,
    deleteColumn,
    toggleHeaderRow,
    deleteTable
  } = useEditorActions(editorState)
  const editorActionGroups = (): EditorActionGroup[] => {
    return [
      {
        id: 'navigation',
        title: $gettext('Navigation'),
        actions: [undo(), redo(), zoomMenu()]
      },
      {
        id: 'formatting',
        title: $gettext('Formatting'),
        actions: [
          heading(),
          heading1(),
          heading2(),
          heading3(),
          heading4(),
          blockquote(),
          codeBlock(),
          fontSize(),
          textColor(),
          backgroundColor(),
          bold(),
          italic(),
          underline(),
          strikethrough(),
          codeInline(),
          subscript(),
          superscript()
        ]
      },
      {
        id: 'lists',
        title: $gettext('Lists'),
        actions: [bulletList(), orderedList(), taskList()]
      },
      {
        id: 'text-layout',
        title: $gettext('Text layout'),
        actions: [textAlign(), lineHeight()]
      },
      {
        id: 'text-align',
        title: $gettext('Text align'),
        actions: [
          { ...alignLeft(), showInToolbar: false },
          { ...alignCenter(), showInToolbar: false },
          { ...alignRight(), showInToolbar: false },
          { ...alignJustify(), showInToolbar: false }
        ]
      },
      {
        id: 'insert',
        title: $gettext('Insert'),
        actions: [
          link(),
          image(),
          imageUrl(),
          imageUpload(),
          imageCloud(),
          createTable(),
          date(),
          horizontalRule(),
          menuEmoji()
        ]
      },
      {
        id: 'layout',
        title: $gettext('Layout'),
        actions: layoutActions()
      },
      {
        id: 'table-tools',
        title: $gettext('Table tools'),
        actions: [
          toggleHeaderRow(),
          addRowBefore(),
          addRowAfter(),
          deleteRow(),
          addColumnBefore(),
          addColumnAfter(),
          deleteColumn(),
          deleteTable()
        ]
      },
      {
        id: 'search',
        title: $gettext('Search'),
        actions: [menuSearchAndReplace()]
      },
      {
        id: 'export',
        title: $gettext('Export'),
        actions: [print()]
      }
    ]
  }

  return {
    editorContentType,
    serialize,
    deserialize,
    extensions,
    editorActionGroups
  }
}
