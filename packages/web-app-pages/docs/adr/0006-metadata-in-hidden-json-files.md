---
type: Decision
title: 'Order, icons and comments are in hidden JSON files'
description: 'Each folder describes its children in .pages.json, comments and covers are in /.pages in the root of the space.'
tags: [storage]
status: draft
generated: { by: claude-code/claude-opus-5-6, at: '2026-12-27T12:30:24Z' }
---

# Context

The order of pages, their icons and covers are the same for everybody, but files have no field for them. Comments belong to a note but shouldn't be in its content, where they would reach every reader of the file.

# Decision

- `.pages.json` in a folder describes what is directly in it, by file id.
- `/.pages` in the root of the space has one file with comments per note, named after the file id, and the uploaded covers.

[useJsonFile.ts](../../src/composables/useJsonFile.ts) reads a file, changes it and writes it with its ETag. If somebody else was faster, it reads again and repeats the change, up to four attempts. The exact formats are in [stored files](../storage.md).

# Consequences

- Ids survive renaming. Comments also survive moving within the space, because their folder is in the root.
- Icons have to follow when a page moves to another folder. [useFolderMetaSync.ts](../../src/composables/useFolderMetaSync.ts) does that for moves in the web app. A move with a sync client loses the icon.
- `change` functions can run more than once, so they must not have side effects.
- A broken `.pages.json` costs order and icons, never content. The parsers throw for something that isn't JSON, so nobody overwrites it, and they keep fields they don't know.
- Who only has a share can't reach `/.pages`, so there are no comments in shares.
- Comments of others appear on the next load, not live.
- The file with the comments can be read by every member of the space.
