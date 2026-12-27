---
type: Decision
title: 'The page of a folder is an index file'
description: 'A folder shows _index.ocnote or _index.md as its content. A note that gets a subpage becomes such a folder.'
tags: [storage, structure]
status: draft
generated: { by: claude-code/claude-opus-5-6, at: '2026-12-27T12:30:24Z' }
---

# Context

In a wiki every page can have subpages. In a file system only folders can contain something, and a folder has no text.

# Decision

The page of a folder is the file `_index.ocnote` or `_index.md` in it. The view never lists it, the folder stands for it and gives it its title.

A note `X.ocnote` that gets its first subpage becomes `X/_index.ocnote`. The file is moved, not copied.

# Consequences

- The note keeps its file id, and with it versions and shares.
- Its place in the order moves to the new folder, because it belongs to the id that is listed. The folder shows the icon of its index file.
- Only notes can become a folder. Markdown files can't have subpages, although `_index.md` is read.
- Renaming the page of a folder renames the folder.
- An index file can't be moved, sorted or named on its own. Code that lists pages has to leave it out with `isIndexFile`.
