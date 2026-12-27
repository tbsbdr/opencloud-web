---
type: Data Format
title: 'Stored files'
description: 'The hidden files Pages writes next to the documents, and what it keeps in the browser.'
tags: [storage, format]
status: draft
generated: { by: claude-code/claude-opus-5-6, at: '2026-12-27T12:30:24Z' }
---

Pages stores everything about a page as files in the same space. See [ADR 2](adr/0002-files-are-the-only-storage.md) for the reason and [ADR 6](adr/0006-metadata-in-hidden-json-files.md) for how these files are written.

# Files in a space

| Path                                            | Content                                                                                      |
| :---------------------------------------------- | :------------------------------------------------------------------------------------------- |
| `<name>.ocnote`                                 | A note, the JSON document of the editor                                                      |
| `<folder>/_index.ocnote`, `<folder>/_index.md`  | The page of the folder, the first one wins                                                   |
| `<folder>/.pages.json`                          | Order, icons, covers and website options of what is directly in the folder                   |
| `/.pages/comments-<file id>.json`               | The comments of one note. Other characters than letters, digits and `-` in the id become `_` |
| `/.pages/cover-<timestamp or uuid>.<extension>` | An uploaded cover                                                                            |

# Schema

`.pages.json`, from [folderMeta.ts](../src/helpers/folderMeta.ts):

```ts
interface FolderMeta {
  /** file ids, can hold ids of pages that are gone */
  order: string[]
  /** by file id */
  pages: Record<string, PageMeta>
}
interface PageMeta {
  /** an emoji */
  icon?: string
  /** `color:#rrggbb`, or `file:<fileId>` of an image */
  cover?: string
  website?: { hideNavigation?: boolean; hideUpdated?: boolean }
}
```

The comments of a note, from [comments.ts](../src/helpers/comments.ts):

```ts
interface PageCommentsFile {
  /** by the id in the comment marks of the note */
  threads: Record<string, CommentThread>
}
interface CommentThread {
  /** the text it was about at the start */
  quote: string
  resolved: boolean
  messages: { id: string; author: string; authorId: string; text: string; at: string }[]
}
```

The note itself only marks the text with the id of the thread. A website removes these marks before it shows the text.

# Examples

```json
{
  "order": ["storage$space!page-b", "storage$space!page-a"],
  "pages": {
    "storage$space!page-a": { "icon": "🚀", "cover": "color:#20434f" }
  }
}
```

# In the browser

| Local storage key            | Content                                                                   |
| :--------------------------- | :------------------------------------------------------------------------ |
| `oc_pagesAi_<user id>`       | Address, model and key of the AI service, and whether the automatic is on |
| `oc_pagesNew_<user id>`      | The last 50 pages the user created, until they got a name and a place     |
| `oc_pagesFolderContentsView` | Whether the contents of a folder show as cards, gallery, table or board   |

The password of a website is in the session storage as `oc.pages.website.<token>`.
