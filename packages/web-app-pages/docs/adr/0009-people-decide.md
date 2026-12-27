---
type: Decision
title: 'AI suggests, people decide who can see a page'
description: 'Answers of the AI service are checked, changes can be undone, and nothing moves to a shared place without a click.'
tags: [ai, privacy]
status: draft
generated: { by: claude-code/claude-opus-5-6, at: '2026-12-27T12:30:24Z' }
---

# Context

A model can be wrong, and the text it reads can contain instructions of somebody else. The worst case is a private page that ends up where others can see it.

# Decision

- The text of users is sent as content, apart from the instructions. For titles, places and tidying up the instructions also say not to follow anything in it. The actions on selected text (rewrite, translate, summarize, continue) don't say so. Their answer only shows up in the text, where one step back undoes it.
- An answer counts only if it picks something from the list that was sent. For a place that is the number of a folder, never a path.
- Every action offers to undo it right after.
- The automatic names new pages, and moves them on its own only into private folders. If a shared place fits better, it asks.
- Tidying up shows the list of changes first and marks folders where others can see the files.
- "None of these" is always a possible answer. Without it, small models force every file into some folder.

# Consequences

- The automatic is off by default and only touches pages the user created in this browser, once they have left them. It stops if the page is open in another tab or was changed meanwhile.
- Pages in vaults are never sent.
- For tidying up, the service gets the names of all files and the beginning of the text of pages. The content of PDF and Office files is never sent.
- A new feature with AI has to answer the same questions: what is sent, how is the answer checked, who could see the result, and how is it undone.
