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
import { EditorActionGroup, useEditorActions } from '../useEditorActions'
import { TextEditorState } from '../../types'
import {
  Callout,
  Details,
  DetailsContent,
  DetailsSummary,
  Column,
  Columns,
  DateChip,
  Embed,
  FileCard,
  CommentableCode,
  CommentMark,
  createCodeBlockLowlight,
  createLinkExtension,
  createTableOfContentsExtension,
  imageFileHandlerExtension,
  LinkCard
} from '../../extensions'
import { parseNoteProperties } from '../../noteProperties'
import { ContentTypeStrategy, ExtensionsOptions, SerializeOptions } from './types'

export const useStrategyTiptapJson = (editorState: TextEditorState): ContentTypeStrategy => {
  const { $gettext } = useGettext()

  const editorContentType = () => {
    return 'json'
  }

  const serialize = (doc: ProseMirrorNode, { properties = {} }: SerializeOptions = {}): string => {
    return JSON.stringify({
      ...doc.toJSON(),
      ...(Object.keys(properties).length && { properties })
    })
  }

  const deserialize = (content: string): string => {
    return JSON.parse(content)
  }

  const extensions = (options?: ExtensionsOptions): Extension[] => {
    return [
      StarterKit.configure({
        link: false,
        code: false,
        codeBlock: false,
        undoRedo: options?.yjs ? false : undefined
      }),
      CommentableCode,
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
      DateChip.configure({ label: $gettext('Date') }),
      Column,
      Columns,
      Details.configure({ toggleLabel: $gettext('Toggle section') }),
      DetailsSummary,
      DetailsContent,
      Callout.configure({
        labels: {
          info: $gettext('Info box'),
          warning: $gettext('Warning box'),
          success: $gettext('Success box')
        }
      }),
      LinkCard,
      Embed,
      FileCard,
      CommentMark
    ]
  }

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
    calloutInfo,
    calloutWarning,
    calloutSuccess,
    details,
    columns2,
    columns3,
    date,
    link,
    menuEmoji,
    image,
    menuSearchAndReplace,
    imageUrl,
    imageUpload,
    imageCloud,
    fileCloud,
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
          fileCloud(),
          createTable(),
          date(),
          horizontalRule(),
          menuEmoji()
        ]
      },
      {
        id: 'layout',
        title: $gettext('Layout'),
        actions: [
          calloutInfo(),
          calloutWarning(),
          calloutSuccess(),
          details(),
          columns2(),
          columns3()
        ]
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
    parseProperties: parseNoteProperties,
    extensions,
    editorActionGroups
  }
}
