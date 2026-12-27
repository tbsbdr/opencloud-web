---
type: Decision
title: 'The web client puts Recent together'
description: 'A workaround until the backend can answer what a user worked on lately.'
tags: [recent, activities, workaround]
status: draft
generated: { by: claude-code/claude-opus-5-6, at: '2026-12-27T20:16:11Z' }
---

# Context

The Recent view lists what the user opened, edited or uploaded lately, in all spaces and the same on every device. The backend has no request for that:

- The activities know who changed what and when, but only for one space or resource per request. They can't be filtered by user, so the changes of everybody else come along.
- Nothing on the server remembers what a user opened.

The best solution is a backend that knows both. It isn't there yet, and the view is useful before that.

# Decision

This is a workaround. The web client collects the list on its own:

- What the user edited or uploaded comes from the activities of their spaces, filtered in the browser.
- What the user opened is stored in the hidden file `.recent.json` in their personal space. Local storage would be simpler, but every device would have another list.

[Recent](../recent.md) describes the steps and limits.

# Consequences

- The list can be incomplete. In a space with more than 2000 newer changes, an upload of the user is missing unless they opened the file.
- The browser loads far more than it shows. In a test with ten spaces and 5800 changes by five other people, the first list was there after about 1 second and the complete one after about 3.6 seconds.
- Only what is opened in the web client counts as opened. The desktop and mobile apps don't write to the file.
- Every write to the file is an upload, and the server keeps a version of it.
- Don't add more rules to the client to work around these limits. They belong into the backend.

# What would replace it

One request to the backend that returns the recent resources of the signed-in user. It needs:

- all spaces and received shares at once, newest first, with paging
- the last action of the user per resource (opened or edited) and its time
- openings from all clients, recorded by the server
- a filter by type, so that it applies to everything and not only to the loaded entries
- a hint that many items changed at once, or enough data to group them

The view can stay as it is then. `useRecentResources` would do that one request, and `useRecentFile`, `useRecentlyOpened`, `recentChanges.ts` and the file `.recent.json` could go.

A smaller step would help as well: a filter by user for the activities. The view would then get only the changes of the user and wouldn't have to look further back because of others.
