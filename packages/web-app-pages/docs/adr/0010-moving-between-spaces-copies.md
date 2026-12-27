---
type: Decision
title: 'Moving a page to another space copies it'
description: 'Files can not be moved between spaces, so the page gets copied and the original goes to the trash.'
tags: [storage, structure]
status: draft
generated: { by: claude-code/claude-opus-5-6, at: '2026-12-27T12:30:24Z' }
---

# Context

Pages often start in the personal space and belong to a team later. OpenCloud can't move files between spaces. A copy alone would leave two versions.

# Decision

[useSpaceTransfer.ts](../../src/composables/useSpaceTransfer.ts) copies the page with its comments, icon and cover. It then checks that nobody changed the original meanwhile, opens the copy and puts the original into the trash. Undo takes the original out of the trash again.

# Consequences

- The copy has a new file id. Links to the page, its shares and its versions don't come along.
- Files that lie next to a page stay in the old space. The automatic therefore keeps pages that show files in their space.
- If a step fails, the page is in both places rather than in none, and the user is told so.
- Pages in shares can only move within the share, because its comments and trash belong to its owner.
