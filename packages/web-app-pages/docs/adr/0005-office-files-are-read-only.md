---
type: Decision
title: 'Office files are for reading, a copy is for editing'
description: 'The view shows Office files in their app without editing, and can turn their content into a new page.'
tags: [office]
status: draft
generated: { by: claude-code/claude-opus-5-6, at: '2026-12-27T12:30:24Z' }
---

# Context

Teams have Word, Excel and PowerPoint files next to their pages and want to read them in the same place. A page can't do everything these formats do, so saving a page back into an Office file would lose content.

# Decision

The view opens Office files in the installed Office app with `view_mode=read`. A bar above the file offers two ways on: edit the original in its app, or create a page with its content next to it. The code calls the second one converting, the [glossary](../glossary.md) calls the result a working copy.

Conversion runs in the browser, for `docx`, `xlsx` and `pptx`.

# Consequences

- The original never changes through Pages.
- The two are not connected. Later changes to one don't show up in the other.
- Layout is lost on purpose, a page has its own. Images, charts and drawings that can't be shown leave a note in the text.
- Reading needs an Office app in the installation. The conversion doesn't.
- The converters are big and must stay lazy imports.
