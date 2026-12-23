# ADR 0002: No packages until something needs one

| | |
|---|---|
| **Status** | Proposed (2026-12-23). The first version is built this way |
| **Decided by** | the owner, when accepted |

## Context

The first version needs a web server, a database, a TypeScript setup and a screen. Node.js 24 has the first three built in: `node:http`, `node:sqlite`, and running TypeScript files directly.

## Options

1. **Only what Node.js has.** Nothing to install, update or trust. The server removes the types from the browser files when it sends them. We write small helpers ourselves, such as the check of tool inputs.
2. **React, Vite, Express and a schema library.** Known tools, and interface code from the reference projects fits more easily. It adds many packages before the app needs them.

## Decision

Option 1 is proposed for now.

## Consequences

- **Easier:** starting the app, reviewing it, keeping it safe.
- **Harder:** reusing interface code from the reference projects, which use React.
- **Types are not checked at start.** Node.js removes types without checking them. A type check needs the packages `typescript` and `@types/node`. Until the owner approves them, use a copy that is already on this computer.
- **Look again** when the pixel office starts, because it may need a drawing library, and when the first real provider is added, because Claude should be called through its official SDK.

## Looked again (2026-12-23)

- **The office needed no drawing library.** The room and the people are drawn with the browser's own canvas.
- **Claude, OpenAI, Gemini, DeepSeek and Ollama are called with direct web requests,** not through their SDKs. One file, `src/server/providers/shared/http.ts`, holds the time limits, the retries and the error messages for the cloud providers.
- **The price of this:** we follow API changes ourselves. An SDK would bring them with an update. Anthropic recommends its SDK for TypeScript projects.
- **For the owner to decide:** keep direct requests, or allow `@anthropic-ai/sdk` for Claude. Only `src/server/providers/claude/claude.ts` would change much.
