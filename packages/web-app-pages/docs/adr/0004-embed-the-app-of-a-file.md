---
type: Decision
title: 'Files open in their own app inside the view'
description: 'The view embeds the app that is registered for a file instead of bringing its own editor.'
tags: [editor, view]
status: draft
generated: { by: claude-code/claude-opus-5-6, at: '2026-12-27T12:30:24Z' }
---

# Context

OpenCloud already has apps for notes, Markdown, PDF and Office files, with saving, locking and working together. The first prototype had an editor of its own and had to do all of that again.

# Decision

The view shows a file with `EmbeddedApp` from `web-pkg`. The app gets a router of its own and doesn't know that it is embedded. It gives the view its editor, its actions and a way to save before it closes.

Texts are shown without toolbar and scrollbar, so title, cover and text are one page.

# Consequences

- Every format that opens somewhere in OpenCloud also opens in the view.
- New blocks for notes are part of the shared editor. They also show up in the Notes app and must not depend on Pages.
- The view has to await `save()` before it shows another file in place of the open one.
- An app needs a moment to load. A folder without a page would make people wait for their first word, so [useFolderDraft.ts](../../src/composables/useFolderDraft.ts) shows a draft first and hands the text over.
