---
type: Decision
title: 'Files are the only storage'
description: 'Pages are normal files in normal folders, without a database or a backend service.'
tags: [storage]
status: draft
generated: { by: claude-code/claude-opus-5-6, at: '2026-12-27T12:30:24Z' }
---

# Context

Wikis usually keep their pages in a database, with their own permissions, versions and search. OpenCloud already has these for files.

# Decision

What belongs together is in one place. A page is a file: an OpenCloud note or a Markdown file. Everything about it is in this file or in what the file system knows about it. A folder of the wiki is a folder of the space. The name of the file is the title of the page. Pages adds no backend service and no database.

# Consequences

- Permissions, versions, trash, sync clients and shares work without extra code. There are no permissions for single pages beyond those of files.
- Every other app and the sync client can change or remove a page at any time. Code has to expect that a file is gone, renamed or changed.
- Whatever needs an overview of a whole space is limited to what the browser can load, or to what the server can search. Links to a page are found with the full text search, so there are none if the server has it switched off.
- Icon, cover and comments are part of the note, see [ADR 6](0006-metadata-in-the-note.md).
