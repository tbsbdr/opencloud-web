---
okf_version: '0.3'
title: OpenCloud Pages
description: 'Structure, terms, stored files and decisions of the Pages view in OpenCloud Web. Use it before changing packages/web-app-pages.'
license: AGPL-3.0
---

# Start here

- [Architecture](architecture.md) - How Pages plugs into the Files app, where which code is, and the rules a change has to keep.
- [Glossary](glossary.md) - The terms used in code, texts and decisions of Pages.
- [Stored files](storage.md) - The hidden files Pages writes next to the documents, and what it keeps in the browser.

# Decisions

- [1. Pages is a view of the Files app](adr/0001-view-of-files.md) - No app, navigation or header of its own: Pages is a further view next to list and tiles.
- [2. Files are the only storage](adr/0002-files-are-the-only-storage.md) - Pages are normal files in normal folders, without a database or a backend service.
- [3. The page of a folder is an index file](adr/0003-index-file-for-folders.md) - A folder shows _index.ocnote or _index.md as its content. A note that gets a subpage becomes such a folder.
- [4. Files open in their own app inside the view](adr/0004-embed-the-app-of-a-file.md) - The view embeds the app that is registered for a file instead of bringing its own editor.
- [5. Office files are for reading, a copy is for editing](adr/0005-office-files-are-read-only.md) - The view shows Office files in their app without editing, and can turn their content into a new page.
- [6. Order, icons and comments are in hidden JSON files](adr/0006-metadata-in-hidden-json-files.md) - Each folder describes its children in .pages.json, comments and covers are in /.pages in the root of the space.
- [7. A website is a public link](adr/0007-website-is-a-public-link.md) - Publishing creates a normal public link with read access, and a route of the app shows it as a website.
- [8. Users connect their own AI service](adr/0008-own-ai-service.md) - The browser talks directly to an OpenAI-compatible service, with settings that stay in this browser.
- [9. AI suggests, people decide who can see a page](adr/0009-people-decide.md) - Answers of the AI service are checked, changes can be undone, and nothing moves to a shared place without a click.
- [10. Moving a page to another space copies it](adr/0010-moving-between-spaces-copies.md) - Files can not be moved between spaces, so the page gets copied and the original goes to the trash.

# Keeping this up to date

- Change the affected file in the same pull request as the code.
- A decision that no longer holds stays: set `status: deprecated` and `superseded_by` to the new one.
- `status: draft` means that nobody has reviewed the text yet. Remove it after a review and add yourself to `verified`.
