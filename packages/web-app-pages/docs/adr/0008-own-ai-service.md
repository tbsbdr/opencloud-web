---
type: Decision
title: 'Users connect their own AI service'
description: 'The browser talks directly to an OpenAI-compatible service, with settings that stay in this browser.'
tags: [ai, privacy, security]
status: draft
generated: { by: claude-code/claude-opus-5-6, at: '2026-12-27T12:30:24Z' }
---

# Context

Suggesting titles and places or rewording a text needs a language model. OpenCloud has none, and many of its users choose it to decide themselves where their data goes.

# Decision

Users connect a service with an OpenAI-compatible chat interface: a local Ollama, a model of their company or a provider. They enter address, model and key. The browser sends requests straight to the service. OpenCloud never sees them.

The settings, key included, are in the local storage of the browser, by account.

Without a service everything else in Pages works.

# Consequences

- No backend and no central costs. Administrators can't provide one service for everybody yet.
- The service has to allow requests from the address of OpenCloud (CORS), and the security policy of OpenCloud (CSP) has to allow the service.
- The settings have to be entered again in every browser.
- Every script that runs in OpenCloud can read the key. A stored key is only as safe as the page.
- Models differ a lot. Code must work with small ones: short prompts, one question per request, and an answer that is checked before it is used, see [ADR 9](0009-people-decide.md).
