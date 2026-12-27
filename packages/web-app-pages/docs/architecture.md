---
type: Architecture
title: 'Architecture'
description: 'How Pages plugs into the Files app, where which code is, and the rules a change has to keep.'
tags: [architecture, extensions]
status: draft
generated: { by: claude-code/claude-opus-5-6, at: '2026-12-27T12:30:24Z' }
---

Pages has no frame of its own. [index.ts](../src/index.ts) registers extensions, and the Files app shows them. See [ADR 1](adr/0001-view-of-files.md) for the reason.

# Extension points

| What                                     | Extension point                 | Code                                                                                                             |
| :--------------------------------------- | :------------------------------ | :--------------------------------------------------------------------------------------------------------------- |
| The view                                 | `app.files.folder-views.folder` | [PagesView.vue](../src/components/PagesView.vue)                                                                 |
| Pages in the folder trees of the sidebar | `app.files.nav-tree`            | [usePagesNavTree.ts](../src/composables/usePagesNavTree.ts)                                                      |
| A click opens a document as page         | `global.files.default-action`   | [useOpenPageAction.ts](../src/composables/useOpenPageAction.ts)                                                  |
| Actions in the menus                     | `global.files.context-actions`  | the `use…Action.ts` composables                                                                                  |
| Import                                   | `app.files.upload-menu`         | [useImportPageAction.ts](../src/composables/useImportPageAction.ts)                                              |
| Comments and website in the sidebar      | `global.files.sidebar`          | [CommentsPanel.vue](../src/components/CommentsPanel.vue), [PublishPanel.vue](../src/components/PublishPanel.vue) |

There are two routes of its own: `/pages/new` creates a page in the personal space, and `/pages/website/<token>` shows a [website](glossary.md) without the layout of the app.

# How a page opens

1. The route is the one of the folder. The query item `pageId` has the file id of the page. Without it, the folder shows its index file.
2. [useCurrentPage.ts](../src/composables/useCurrentPage.ts) finds the file in the folder.
3. `PagesView` looks for the app that opens the file and shows it with `EmbeddedApp` from `web-pkg`. See [ADR 4](adr/0004-embed-the-app-of-a-file.md).
4. A folder without an index file shows a draft instead. The first change creates the file, see [useFolderDraft.ts](../src/composables/useFolderDraft.ts).
5. [useOpenPage.ts](../src/composables/useOpenPage.ts) tells menus and sidebar which page is open.

# Where to look

| Topic                                        | Start here                                                                                                                                                                                                                |
| :------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| What counts as a page, names, routes         | [helpers/pages.ts](../src/helpers/pages.ts)                                                                                                                                                                               |
| Creating files, turning a page into a folder | [usePageFiles.ts](../src/composables/usePageFiles.ts), [useSubpages.ts](../src/composables/useSubpages.ts)                                                                                                                |
| Icon, cover, comments                        | [usePageDecoration.ts](../src/composables/usePageDecoration.ts), [usePageComments.ts](../src/composables/usePageComments.ts), for pages that are not open [usePageProperties.ts](../src/composables/usePageProperties.ts) |
| Order of a folder                            | [useFolderMeta.ts](../src/composables/useFolderMeta.ts)                                                                                                                                                                   |
| Moving and undo                              | [useMovePage.ts](../src/composables/useMovePage.ts), [useSpaceTransfer.ts](../src/composables/useSpaceTransfer.ts)                                                                                                        |
| Requests to the AI service                   | [useAi.ts](../src/composables/useAi.ts)                                                                                                                                                                                   |
| Prompts and reading the answers              | [organize.ts](../src/helpers/organize.ts), [tidyUp.ts](../src/helpers/tidyUp.ts), [aiTasks.ts](../src/helpers/aiTasks.ts)                                                                                                 |
| Titles, places, tidying up                   | [usePageSuggestions.ts](../src/composables/usePageSuggestions.ts), [useAutoOrganize.ts](../src/composables/useAutoOrganize.ts), [useTidyUpPlan.ts](../src/composables/useTidyUpPlan.ts)                                   |
| Website                                      | [useWebsite.ts](../src/composables/useWebsite.ts), [usePublicFiles.ts](../src/composables/usePublicFiles.ts), [usePublishing.ts](../src/composables/usePublishing.ts)                                                     |
| Import and export                            | [usePageConversion.ts](../src/composables/usePageConversion.ts), [usePageExport.ts](../src/composables/usePageExport.ts), `helpers/import`, `helpers/docx`                                                                |

# Rules to keep

- **Shared packages don't know Pages.** The editor blocks, `EmbeddedApp` and the extension points are in `web-pkg` and `web-app-files`, where other apps use them too. Something only Pages needs belongs in this package.
- **Load on demand.** `index.ts` is loaded with every start of OpenCloud. Whatever brings the editor or a converter along has to be a lazy import.
- **Save before moving.** The open page writes to its old path as long as it has changes. Call `save()` of the open page before you rename or move it, and stop if it resolves to `false`.
- **Keep together what belongs together.** What describes a page is a property of its note, not another file. Only the order of a folder has one, change it only through `useFolderMeta`. See [stored files](storage.md).
- **Leave vaults alone.** Nothing from a vault goes to the AI service, into a website or to another folder.
- **Check write permission on the target** with `canUpload` before you offer it.

# Tests

Unit tests are in `tests/unit` with the same structure as `src`. Most run composables against a mocked WebDAV client. From the root of the repository: `pnpm test:unit --run packages/web-app-pages`. There are no end-to-end tests yet.
