---
type: Decision
title: 'Pages is a view of the Files app'
description: 'No app, navigation or header of its own: Pages is a further view next to list and tiles.'
tags: [view, extensions]
status: draft
generated: { by: claude-code/claude-opus-5-6, at: '2026-12-27T12:30:24Z' }
---

# Context

People who write in Pages work in the same folders they use in Files. A first prototype was an app of its own, with its own navigation, tree and menus. That gave two places for the same folder, and people had to know which one they were in.

# Decision

Pages is a folder view of the Files app. It uses the sidebar, breadcrumbs, menus and permissions of Files. The open page is a query item with its file id on the route of the folder.

The view is for signed-in users in spaces and shares. It is off for public links and in embed mode.

# Consequences

- The Files app needs extension points for what the view adds: pages in the folder trees, another default action, and views that fill the page.
- Page actions go into the menu of Files. Don't add a second menu, header or navigation.
- A link to a page still works after the page was renamed, because it finds the page by its id. If the page moved to another folder of the space, the link has to be copied again.
- Opening a link to a page switches the viewer to the Pages view.
