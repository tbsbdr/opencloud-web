---
type: Architecture
title: 'Recent'
description: 'Where the entries of the Recent view come from, how they get merged, and what is missing.'
tags: [recent, activities, storage]
status: draft
generated: { by: claude-code/claude-opus-5-6, at: '2026-12-27T20:16:11Z' }
---

The view at `/files/recent` lists what the signed-in user opened, edited or uploaded, up to 100 entries. The backend has no request for that, so the web client puts the list together. [ADR 1](adr/0001-recent-in-the-web-client.md) has the reasons and what should replace it.

It is the start page, because it is the first entry in the sidebar. There are two exceptions: if OpenCloud is embedded, e.g. to choose a file, the entry is missing and the personal space is the start page. Users without a personal space, e.g. guests, get redirected to their own start page. The app switcher and links to `/files` still open the personal space.

# Where the code is

| File                                                                     | What it does                                                           |
| :----------------------------------------------------------------------- | :--------------------------------------------------------------------- |
| [RecentView.vue](../src/views/RecentView.vue)                            | Tiles, the list per period, texts and the filter                       |
| [RecentTypeFilter.vue](../src/components/Recent/RecentTypeFilter.vue)    | The buttons for the types                                              |
| [useRecentResources.ts](../src/composables/recent/useRecentResources.ts) | Loads both sources and merges them                                     |
| [useRecentlyOpened.ts](../src/composables/recent/useRecentlyOpened.ts)   | Remembers what the user opens, runs in the background of the Files app |
| [useRecentFile.ts](../src/composables/recent/useRecentFile.ts)           | Reads and changes `.recent.json`                                       |
| [recentChanges.ts](../src/helpers/recentChanges.ts)                      | Groups many changes at once, e.g. an upload                            |
| [recent.ts](../src/helpers/recent.ts)                                    | Format of the file, merging, periods and types                         |

# Source 1: what the user opened

1. A folder view or an app that has loaded its file publishes the event `runtime.resource.opened`.
2. `useRecentlyOpened` turns it into an entry with the file id and the time. These don't count:
   - everything in public links and vaults, hidden files and the root of a space
   - folders without a page, as they are only the way to a file
   - folders the user leaves within 3 seconds
   - the same resource again within 10 minutes, if nothing else was opened in between
3. The page of a folder (`_index.ocnote`, `_index.md`) counts as its folder.
4. The entries get written 10 seconds after the last opening, after 60 seconds at the latest, or when the tab goes into the background. Several openings share a write that way. Until then the view takes them from memory.

They go into `.recent.json` in the root of the personal space, at most 100, newest first:

```json
{
  "opened": [
    { "id": "storage$space!file-b", "at": "2026-01-02T09:30:00.000Z" },
    { "id": "storage$space!file-a", "at": "2026-01-01T10:00:00.000Z" }
  ]
}
```

Before each write the file is read again, and the write only succeeds if nobody changed it meanwhile. Otherwise it is repeated, up to four attempts, so the entries of other devices stay. A broken file counts as empty and is replaced with the next write. Users without a personal space don't have the view.

# Source 2: what the user edited

The activities of the server have every change in a space. The view asks for them per space:

1. It takes the personal space and the project spaces that changed within the last 30 days, the ten latest of them.
2. For each one it loads the latest 200 activities, all at the same time. If a space fails, the others still count.
3. It drops the activities of other people, those about shares, and hidden files.

Those 200 are the changes of all people. In a busy space they can cover only a few minutes. After the first list is shown, a second step therefore loads up to 2000 activities for the spaces that need it. A space needs it if there are more activities than loaded, and the oldest loaded one is

- newer than the last entry of a full list, or
- newer than 30 days if the list is not full.

Otherwise nothing older could get into the list. If the second step fails, the first list stays.

# Many changes at once

An upload of 200 files should be one entry, not 200. `summarizeChanges` does that per space:

1. Changes with pauses of at most 10 minutes between them belong together.
2. They are grouped by folder. If the folder itself is new or changed as well, the topmost such folder stands for all of them.
3. A new folder with fewer than 10 changes goes along with the folder it was added to, so many small folders become one entry too.
4. A group with 10 or more items becomes one entry for the folder, with their number. In the root of a space there is no folder to show, so the latest item stands for the others.
5. The 20 latest items of such a group are kept aside. They only show up when the user filters by their type.

# Merging

1. Both sources are merged. Each resource is there once with its latest action, the newest 100 stay.
2. One search by file id loads the resources. What was deleted or is no longer shared with the user is missing in the answer and so in the list.
3. What lies in a hidden folder is dropped, as the activities don't tell the path.
4. A second search finds out which of the folders have a page.

# What the view shows

- Folders are listed only if they have a page or stand for many items. Folders the user just opened, created or renamed are not.
- The latest five entries are tiles, three on a phone. The others follow by period: today, yesterday, last 7 days, older.
- The filter by type works on the loaded entries and does not load more. It is in the query of the route as `q_type`.
- Folders with a page and Markdown files count as pages. Types without a button, e.g. videos and archives, only show without a filter.

# Limits

- A change shows up after about ten seconds, as the server collects activities before it stores them.
- After more than 2000 newer changes in a space, what the user edited there is missing. What they opened in the browser is still there.
- Only ten spaces are asked, so changes in further ones are missing.
- What the user changes in a received share is missing if they didn't open it, as only their own spaces are asked.
- Opening a file in the desktop or mobile app is not recorded. Changes from there are, through the activities.
- If the tab crashes or a write fails right before it closes, the last openings are lost.
- The number of an upload is cut off with the activities. The view shows more than 999 as "999+".
- When the second step adds older entries, the list can shift once while the user looks at it.
