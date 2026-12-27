---
type: Data Format
title: 'Stored files'
description: 'What Pages stores in a note and next to it, and what it keeps in the browser.'
tags: [storage, format]
status: draft
generated: { by: claude-code/claude-opus-5-6, at: '2026-12-27T12:30:24Z' }
---

Everything about a page is in the file of the page. See [ADR 2](adr/0002-files-are-the-only-storage.md) and [ADR 6](adr/0006-metadata-in-the-note.md) for the reasons.

# Files in a space

| Path                                           | Content                                                                                 |
| :--------------------------------------------- | :-------------------------------------------------------------------------------------- |
| `<name>.ocnote`                                | A note: the JSON document of the editor, with icon, cover, website options and comments |
| `<folder>/_index.ocnote`, `<folder>/_index.md` | The page of the folder, the first one wins                                              |
| `<folder>/.pages.json`                         | The manual order of what is directly in the folder                                      |

# Properties of a note

They are in the key `properties` of the note, next to `type` and `content`. The editor of web-pkg reads and writes them for every app that opens notes, it doesn't know what they mean. Pages uses these names, from [pageProperties.ts](../src/helpers/pageProperties.ts) and [comments.ts](../src/helpers/comments.ts):

| Name           | Value                                                                       |
| :------------- | :-------------------------------------------------------------------------- |
| `icon`         | An emoji                                                                    |
| `cover`        | `color:#rrggbb`, or an image as data URL, at most 1200 pixels wide and high |
| `website`      | `{ hideNavigation?: boolean, hideUpdated?: boolean }`                       |
| `comment:<id>` | One comment or answer                                                       |

```ts
interface PageComment {
  author: string
  authorId: string
  /** Markdown, bold and lists */
  text: string
  /** ISO date */
  at: string
  /** only for the first comment of a thread: the text it is about */
  quote?: string
  resolved?: boolean
  /** only for an answer: the id of the first comment */
  replyTo?: string
}
```

The text is marked with the id of the first comment.

# Examples

A note:

```json
{
  "type": "doc",
  "content": [
    {
      "type": "paragraph",
      "content": [
        {
          "type": "text",
          "text": "Start in May",
          "marks": [{ "type": "comment", "attrs": { "id": "a1" } }]
        }
      ]
    }
  ],
  "properties": {
    "comment:a1": {
      "author": "Ada",
      "authorId": "ada",
      "text": "Or in June?",
      "at": "2026-01-01T10:00:00Z",
      "quote": "Start in May"
    },
    "icon": "🚀"
  }
}
```

`.pages.json`, with file ids. It can hold ids of pages that are gone:

```json
{ "order": ["storage$space!page-b", "storage$space!page-a"] }
```

# In the browser

| Local storage key            | Content                                                                   |
| :--------------------------- | :------------------------------------------------------------------------ |
| `oc_pagesAi_<user id>`       | Address, model and key of the AI service, and whether the automatic is on |
| `oc_pagesNew_<user id>`      | The last 50 pages the user created, until they got a name and a place     |
| `oc_pagesFolderContentsView` | Whether the contents of a folder show as cards, gallery, table or board   |

The password of a website is in the session storage as `oc.pages.website.<token>`.
