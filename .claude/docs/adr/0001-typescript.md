# ADR 0001: TypeScript for the whole app

| | |
|---|---|
| **Status** | Accepted (2026-12-23) |
| **Decided by** | the owner |

## Context

The app needs a server that runs agents, a user interface with an office view, and adapters for several model providers. We plan to borrow parts from T3 Code, Paperclip and Pixel Agents. GitHub reports TypeScript as the main language of all three (checked 22 December 2026).

## Options

1. **TypeScript for server and interface.** Borrowed code can be reused with small changes. Events and task types are defined once and shared by both sides. Official SDKs exist for Claude and Gemini, and DeepSeek and Ollama accept the OpenAI format. Node.js and pnpm are already installed.
2. **Python server, TypeScript interface.** Strong libraries for AI and documents. Borrowed server code must be rewritten, and shared types exist twice.
3. **Rust server, TypeScript interface.** Fast, small and safe. OpenCode is now mainly Rust. Slower to write and to review, and little of the borrowed server code fits.

## Decision

Option 1: it reuses the most and keeps one language to review.

## Consequences

- **Easier:** borrowing, sharing types, one toolchain.
- **Harder:** document work such as Word and PDF files may need a helper process in another language.
- **Not decided here:** the framework and the database. Each gets its own decision record.
