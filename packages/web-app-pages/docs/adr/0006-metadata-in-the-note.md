---
type: Decision
title: 'Icon, cover and comments are in the note'
description: 'A note holds everything that belongs to it, only the order of a folder has a file of its own.'
tags: [storage]
status: draft
generated: { by: claude-code/claude-opus-5-6, at: '2026-12-27T13:00:00Z' }
---

# Context

Icons, covers and comments belong to one page. In files next to it they would have to follow whenever the page is moved, copied or shared, and get lost where that isn't possible, e.g. with a sync client.

# Decision

- A note has properties besides its text. Icon, cover, website options and comments are properties, see [stored files](../storage.md).
- The editor of web-pkg keeps the properties in the shared document next to the text. They are saved with the note, also by the text editor.
- Every comment and every answer is a property of its own, so two people can comment at the same time.
- The order of a folder belongs to none of its pages alone. It is in `.pages.json` in the folder, and only [useFolderMeta.ts](../../src/composables/useFolderMeta.ts) changes it.

# Consequences

- Moving, copying, sharing and restoring a version takes everything along without extra code. An older version also brings back its older comments.
- Changes appear live for everybody who has the page open.
- **Who can read a note can read its comments**, also with a public link. Only the view hides them there.
- Who can only read a note can't comment on it.
- Markdown, PDF and Office files have no icon, cover or comments. A folder has them through its index file, if that is a note.
- The tree and the overviews have to read each note to show its icon. [usePageProperties.ts](../../src/composables/usePageProperties.ts) reads at most four at a time, and again only if the ETag changed.
- An uploaded cover makes the note bigger, so it gets scaled down first.
