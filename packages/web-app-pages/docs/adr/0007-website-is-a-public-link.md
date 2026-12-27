---
type: Decision
title: 'A website is a public link'
description: 'Publishing creates a normal public link with read access, and a route of the app shows it as a website.'
tags: [website, sharing, security]
status: draft
generated: { by: claude-code/claude-opus-5-6, at: '2026-12-27T12:30:24Z' }
---

# Context

People want to publish a page for readers without an account. OpenCloud has public links, with passwords, rules for them and a way to take them back.

# Decision

Publishing creates a public link of the type `view` for the page or its folder. The route `/pages/website/<token>` reads the files behind it and shows them as a website, without anything of the app around them.

The website doesn't use the WebDAV client of the app. That client takes the password of a link from the auth store, which would turn the whole app into the one of the link. [usePublicFiles.ts](../../src/composables/usePublicFiles.ts) sends its own requests, without the session of the user.

# Consequences

- The rules for links and passwords are those of Files. There is no second place to manage them.
- Visitors can get **every file** in a published folder with the link, also those the website doesn't list. The panel says so.
- The website doesn't show comments, but they are in the note that visitors load. The panel says so.
- The root of a space can't be published as a folder, that would be everything in the space. Vaults can't be published either.
- Pages change on the website as soon as they are saved. There is no draft state.
- Publishing again after unpublishing gives another address.
