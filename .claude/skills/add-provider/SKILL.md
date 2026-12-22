---
name: add-provider
description: "Connect a cloud model provider (Claude, DeepSeek, Gemini, OpenAI-compatible or other) with an API key, or change how one is called. Covers the adapter, capabilities, provider differences, errors, usage and model lists."
---

# Add a model provider

A provider adapter turns our request into the provider's format and the answer back into ours. Nothing outside the adapter knows the provider's name.

## Steps

1. **Read the current official docs first.** Model ids, prices, limits and parameters change every few months. Start here:

   | Provider | Docs |
   |---|---|
   | Claude | load the `claude-api` skill, or https://platform.claude.com/docs |
   | DeepSeek | https://api-docs.deepseek.com |
   | Gemini | https://ai.google.dev/gemini-api/docs |
   | Ollama | https://docs.ollama.com and the local-models skill |

2. **Choose the format.** Use the provider's official SDK when it has one. An "OpenAI-compatible" address is fine for a first connection, but it can hide features and differences. Use Claude through its own SDK.
3. **Declare what each model can do,** as data: tools, parallel tools, images, structured output, thinking levels, context size, output limit, prompt caching, price entry. Fill it from the docs or the provider's model list. The rest of the app reads this and never asks "is it Claude?".
4. **Map both ways:** messages, tool definitions, tool results, end states (agent-loop skill), usage (budgets-and-cost skill).
5. **Keep the raw assistant message** next to our version of it, and send the raw one back. See the table below.
6. **Turn errors into our own kinds:** wrong key, no balance, rate limited (with the wait time), too long, refused, bad request, server error, no connection. Only some can be retried.
7. **Read the key from the environment,** on the server only. A missing key means "not set up", with the variable's name. It is not a crash.
8. **Add a connection check** that the owner starts: one tiny request that shows the model, the time and the cost. Never call a paid model at startup to see whether it works.

## Differences that break harnesses (checked 22 December 2026)

| Provider | Watch out for |
|---|---|
| Claude | Return thinking blocks unchanged. Current models reject sampling settings such as `temperature`, and the newest reject forcing a tool with `tool_choice`. A refusal is a normal answer with its own stop reason. System text is a separate field |
| DeepSeek | Thinking is on by default. When a request has tools, send back `reasoning_content` from all earlier turns. `temperature` is ignored in thinking mode, with no error. Error 402 means the balance is empty, so don't retry. The price depends on the hour |
| Gemini | Return thought signatures unchanged. Only part of JSON Schema is supported, and a tool's parameters can't start with `anyOf`. Google advises at most 10 to 20 active tools |
| Ollama | Its OpenAI-style chat endpoint doesn't support `tool_choice`. The context is small unless you set it. No price, but one slow queue |

Check the row again before you rely on it.

## Pitfalls

- **Moving a running conversation to another provider.** Its thinking and signatures mean nothing there, and the cache is lost. Start a new run with a written summary instead.
- **Silent fallback.** If a model fails and another answers, the owner must see it: quality, price and privacy all change. Record an event.
- **One schema for all.** Keep tool schemas simple: an object with flat fields and enums. Then check the arguments yourself for every provider.
- **Tool calls written as text.** Weak models sometimes print the call instead of making it. Treat it as a failed turn. Don't parse prose.
- **Guessing usage.** Take token counts from the response. If a stream was cut and has none, record "unknown", not zero.

## Done when

- [ ] A run with two tool calls in one turn, then a final answer, works on the real provider.
- [ ] A wrong key, an empty key and a rate limit each show a clear message without the key.
- [ ] Usage and cost for that run match the provider's own numbers.
- [ ] Searching the code for the provider's name finds only its adapter and data files.
- [ ] The docs links and the date are in the provider's data file.
