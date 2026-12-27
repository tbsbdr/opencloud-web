import type { ShallowRef, Ref, MaybeRefOrGetter } from 'vue'
import type { Range } from '@tiptap/core'
import type { Resource } from '@opencloud-eu/web-client'
import type { Editor } from '@tiptap/vue-3'
import type * as Y from 'yjs'
import type { Awareness } from 'y-protocols/awareness'
import type { TableOfContentData } from '@tiptap/extension-table-of-contents'
import type { YjsCollaborator, YjsStatus } from '../composables/yjs'
import type { EditorAction, EditorActionGroup } from './composables'
import type { NoteProperties } from './noteProperties'

export type ContentType = 'plain-text' | 'markdown' | 'html' | 'tiptap-json'

/**
 * Default Y.XmlFragment field name. Shared by `useTextEditor` and the
 * Yjs adapter, which must bind to the same field.
 */
export const DEFAULT_YDOC_FRAGMENT = 'default'

export interface MentionItem {
  id: string
  label: string
}

export interface TextEditorMentionsOptions {
  getItems: (query: string) => MentionItem[] | Promise<MentionItem[]>
  onSelect: (item: MentionItem) => void
  highlightLabels?: string[]
  /** Shown at the bottom of the mention menu. */
  hint?: string
}

export interface LinkSuggestionTarget {
  text: string
  href: string
}

export interface LinkSuggestion {
  id: string
  label: string
  /** e.g. the folder, files often have the same name */
  description: string
  /** Can take a while if there is nothing to link to yet, null if that failed. */
  getLink: () => LinkSuggestionTarget | Promise<LinkSuggestionTarget | null>
  /** what the link leads to, nothing if it gets created */
  resource?: Resource
}

export interface TextEditorLinkSuggestionOptions {
  getItems: (query: string) => Promise<LinkSuggestion[]>
}

export interface TextEditorOptions {
  contentType: ContentType
  modelValue?: Ref<string>
  currentResource?: Ref<Resource>
  /**
   * Accepts a ref or getter, not just a snapshot: a Yjs session can
   * flip the editor read-only mid-edit, and the ProseMirror view has to
   * follow.
   */
  readonly?: MaybeRefOrGetter<boolean>
  /**
   * Whether the editor takes focus once it is mounted. An editor that is one
   * field among several shouldn't pull focus away from the rest of the form.
   * @default true
   */
  autofocus?: boolean
  slashCommands?: boolean
  /**
   * Render raw HTML in markdown through the editor schema instead of keeping its
   * source. Only for viewers that never save: whatever the schema does not know
   * is lost.
   */
  renderHtml?: boolean
  placeholder?: string
  /** Accessible name for the editor's role="textbox" element (aria-label). */
  ariaLabel?: MaybeRefOrGetter<string>
  /**
   * Action ids to exclude from the toolbar and slash commands (e.g. 'image-upload'),
   * including nested dropdown children.
   */
  excludeActions?: string[]
  mentions?: TextEditorMentionsOptions
  /** Offers links after typing [[. */
  linkSuggestions?: TextEditorLinkSuggestionOptions
  tableOfContents?: boolean
  onUpdate?: (content: string) => void
  /**
   * When set, the editor binds its ProseMirror state to this Y.Doc via the
   * `@tiptap/extension-collaboration` extension. Initial content is taken
   * from the Y.Doc state (populated by the host's hydration path) instead
   * of from `modelValue`.
   */
  ydoc?: Y.Doc
  /**
   * Y.XmlFragment field name inside the Y.Doc. Must match the field the
   * Yjs adapter binds to. Defaults to {@link DEFAULT_YDOC_FRAGMENT}.
   */
  ydocFragment?: string
  /**
   * Awareness instance from the same room as `ydoc`. When set, the editor
   * renders remote peer cursors via `yCursorPlugin`. Ignored when `ydoc`
   * is not also set.
   */
  awareness?: Awareness
  /** Current transport status of the hosting Yjs session, if any. */
  yjsStatus?: MaybeRefOrGetter<YjsStatus | null>
}

export interface TextEditorLinkPanelRequest {
  range: Range
  href: string
  text: string
}

export interface TextEditorState {
  sourceMode: Ref<boolean>
  /**
   * Whether the source view may only be read. True for a read-only editor and
   * while a Yjs session is active: the source textarea replaces the
   * ProseMirror view, so its edits would never reach the shared document.
   * Absent means editable.
   */
  sourceModeReadonly?: Ref<boolean>
  linkPanel: Ref<TextEditorLinkPanelRequest | null>
  editorZoom: Ref<number>
  currentResource?: Ref<Resource | null>
  tableOfContents?: Ref<TableOfContentData>
  /**
   * What the view around the editor can do with a text. Shows up in the menus of selected text and
   * of blocks, `toolbarAction` finds the text in the selection.
   */
  viewActions?: ShallowRef<EditorAction[]>
}

export interface TextEditorInstance {
  state: TextEditorState
  editor: ShallowRef<Editor | null>
  contentType: Ref<ContentType>
  /** Derived from the caller's `readonly` option; follows it while mounted. */
  readonly: Ref<boolean>
  /**
   * Whether a Yjs session backs this editor, i.e. it was handed a Y.Doc and a
   * Yjs server is configured. The document can then change without local
   * edits, so views that mirror it have to follow along.
   */
  yjsActive: Ref<boolean>
  /** Current transport status of the hosting Yjs session, if any. */
  yjsStatus: Ref<YjsStatus | null>
  /** Users in the Yjs room, own user first. Empty without an awareness. */
  collaborators: Ref<YjsCollaborator[]>
  showTableOfContents: boolean
  actionGroups(): EditorActionGroup[]
  getContent(): string
  setContent(value: string): void
  /**
   * Whether the content ends with a newline, for formats whose document can't
   * hold it (e.g. markdown). For edits that bypass {@link setContent}, like
   * the source view. Shared with all peers when bound to a Y.Doc.
   */
  setFinalNewline(value: boolean): void
  /**
   * What the document holds besides its text. Reactive, and shared with all peers when bound to a
   * Y.Doc.
   */
  properties: Readonly<ShallowRef<NoteProperties>>
  /** Whether the format can store {@link properties}. */
  hasProperties: boolean
  /** Undefined removes it. Can't be undone by the user. */
  setProperty(name: string, value: unknown): void
  isEmpty: Ref<boolean>
  isFocused: Ref<boolean>
  focus(): void
  blur(): void
  destroy(): void
}
