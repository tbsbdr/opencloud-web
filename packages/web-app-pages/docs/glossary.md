---
type: Glossary
title: 'Glossary'
description: 'The terms used in code, texts and decisions of Pages.'
tags: [terms]
status: draft
generated: { by: claude-code/claude-opus-5-6, at: '2026-12-27T12:30:24Z' }
---

- **Pages view**: The view of the Files app that shows a folder as a wiki. Its name in the code is `resource-pages`.

- **Page**: A file with text to read and write: an OpenCloud note (`.ocnote`) or a Markdown file. The code calls these `isTextPageName`. `isPageFile` is wider: it means every document the view lists, so PDF, text and Office files too.

- **Note**: A page in the `.ocnote` format. Only notes can have comments and subpages. A page created in the view is always a note.

- **Index file**: The file with the page of a folder, `_index.ocnote` or `_index.md`. It is never listed, its folder stands for it. See [ADR 3](adr/0003-index-file-for-folders.md).

- **Folder page**: What a folder shows in the view: its index file, or a draft as long as it has none.

- **Subpage**: A page or folder that lies in the folder of another page.

- **Folder draft**: The empty page of a folder without index file. It exists only in the browser until the first change.

- **Page tree**: The folder trees in the sidebar of Files while they also list pages.

- **Properties**: What a note holds besides its text: icon, cover, website options and comments. See [stored files](storage.md).

- **Folder order**: The hidden file `.pages.json` with the manual order of what is directly in the folder. The code calls it folder meta.

- **Place**: A folder a page can move to, in the same or another space, with everything the user and the AI service need to choose it.

- **Shared place**: A place where others can see the page: every folder of a project space, and every shared folder.

- **Working copy**: The page made from an Office file. The file itself stays as it is. See [ADR 5](adr/0005-office-files-are-read-only.md).

- **Website**: A page or folder behind a public link, shown for readers without an account. See [ADR 7](adr/0007-website-is-a-public-link.md).

- **AI service**: The OpenAI-compatible chat service a user connected. See [ADR 8](adr/0008-own-ai-service.md).

- **Automatic**: The optional naming and sorting of new pages once the user leaves them.

- **Tidying up**: Sorting the documents below a folder into subfolders, after the user confirmed the list of changes.
