# API keys and private data

This app holds paid API keys and the owner's business documents. Treat both as things that must not leak.

- **Keys live in one place:** the owner's `.env` file while we build, or the system's secret store later. The owner fills it. `.env.example` lists the variable names with no values.
- **Never ask the owner to paste a key into the chat.** Say which variable to set and where.
- **Code reads keys by name** from the environment, on the server side only. A key never reaches the interface, a URL, an event, a log line, an error message or a model's context.
- **Use the provider's own variable names:** `ANTHROPIC_API_KEY`, `DEEPSEEK_API_KEY`, `GEMINI_API_KEY`. Google's SDKs prefer `GOOGLE_API_KEY` when both are set.
- **Check that a key exists without printing it:** print "set" or "not set", never a part of the key.
- **Redact on the way in.** Remove keys from an event or a log before it is saved, not when it is shown.
- **Private data goes only where the owner sent it.** Don't put business documents, names or email addresses in web searches, test calls or examples.
- **A leaked key:** tell the owner at once and name the provider. Removing it from the file is not enough; the owner must replace the key.
