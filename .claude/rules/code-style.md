# Code style

The app is TypeScript that Node.js runs directly, so use only syntax that disappears when types are removed: no `enum`, no `namespace`, no parameter properties. Import local files with their `.ts` ending.

- **No comments in code.** A clear name or a smaller function says it. Licence notices on borrowed code stay.
- **Function names say what they do and to what:** `recordToolResult`, not `handle` or `process`.
- **Units in names:** `timeoutMs`, `costUsd`, `contextTokens`.
- **Check data at the edges:** model output, tool input, provider responses, files and network data are parsed against a schema where they enter. Inside, trust the types.
- **Failures are values the caller must handle.** Never swallow an error or turn it into an empty result.
- **No provider names outside the provider's adapter.** Other code asks what a model can do.
- **Settings are data:** models, prices, limits, roles and prompts live in files, not in code.
- **One supported way** to do each thing. When you replace something, delete the old version in the same change.
