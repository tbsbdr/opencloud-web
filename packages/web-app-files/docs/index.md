---
okf_version: '0.3'
title: OpenCloud Files
description: 'How parts of the Files app work that are hard to see from the code. So far this covers the Recent view.'
license: AGPL-3.0
---

# Start here

- [Recent](recent.md) - Where the entries of the Recent view come from, how they get merged, and what is missing.

# Decisions

- [1. The web client puts Recent together](adr/0001-recent-in-the-web-client.md) - A workaround until the backend can answer what a user worked on lately.

# Keeping this up to date

- Change the affected file in the same pull request as the code.
- A decision that no longer holds stays: set `status: deprecated` and `superseded_by` to the new one.
- `status: draft` means that nobody has reviewed the text yet. Remove it after a review and add yourself to `verified`.
