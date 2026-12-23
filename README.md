# Agent harness

A small company of AI agents that you oversee. You say what you want in your own words. The business analyst turns it into requirements, QA checks them, and you approve them. Then the orchestrator can make a plan. An office shows what each agent is doing.

The app starts with a fake model. It is free and needs no API key, but it only repeats your sentences. Choose a real model in Settings when you are ready.

## Start

You need Node.js 24 or newer. There is nothing to install.

```
npm start
```

Then open http://localhost:4700. Press Ctrl+C in the terminal to stop the app. Work in progress is saved, and you can continue it after the next start.

## Use a real model in the cloud

1. Get an API key from one provider:

   | Provider | Before the key works |
   |---|---|
   | [Claude](https://platform.claude.com) | Buy credit first, at least $5. When you make the key, set its **Scope** to one workspace. A key for the whole organization doesn't work in this app |
   | [OpenAI](https://platform.openai.com) | Buy credit when your account has none |
   | [Gemini](https://aistudio.google.com) | You can start for free, but then Google may train on your text. A new key can need a minute. Google may ask you to verify your project first |
   | [DeepSeek](https://platform.deepseek.com) | Add money to your balance. DeepSeek keeps your data in China |

2. Make a file named `.env` in this folder. Write one line for each key you have, with your key after the `=`:

   ```
   ANTHROPIC_API_KEY=
   OPENAI_API_KEY=
   GEMINI_API_KEY=
   DEEPSEEK_API_KEY=
   ```

3. Start the app again and open **Settings**. The provider now says "Key set".
4. Press **Check connection**. It sends one very short request, which can cost a tiny amount.
5. Choose the model for the orchestrator, the business analyst and QA, then save.

Never share the `.env` file or paste a key into a chat. Git ignores the file, and the app never shows a key on the screen or saves it with your work.

## Use a model on this computer

An engine is a program that runs a model on your own computer, for free. Open **Settings** and look at **Engines on this computer**. The app checks your system and your graphics card, and turns off the engines that can't run here. It knows Ollama, LM Studio, llama.cpp, Basalt, Strata, Splash and vLLM.

1. Install one engine from its official page. [Ollama](https://ollama.com/download) is the easiest.
2. Start it with a model. Settings shows how. The model must be able to read at least 16,384 tokens.
3. Open Settings again and choose the model for each role. With Ollama, the list has every downloaded model that can use tools.

The app never installs or starts an engine. It asks only engines on this computer.

## Make a plan

After you approve the requirements, press **Make a plan**. The orchestrator splits the work into tasks: who does each one, what it delivers and which requirements it is for. You approve the plan or say what should change. The app saves the plan, but the team can't carry it out yet.

## Web search

With a Claude or OpenAI model, the business analyst can look up facts on the web, at most three times for each task. You see each question, the answer and links to the sources. The app sends the question only, never your whole text. A search costs $0.01, plus the text the model reads, and it counts for your spending limits. The other models work without web search.

## Speak instead of typing

Speaking works in an up-to-date Chrome. Press **Speak**. The first time, Chrome downloads an English speech pack, and then asks to use the microphone. Your words appear in the text box, and nothing is sent until you press Send. Your voice stays on this computer.

## Spending limits

The app stops before it can spend more than $2 on one idea or $5 in one day. You can change both limits in Settings. Prices are in the `models.json` file of each provider, such as `src/server/providers/claude/models.json`, with the source and the date they were checked.

## Other settings

Set these in `.env`, or as environment variables, before you start the app.

| Name | What it does | Without it |
|---|---|---|
| `PORT` | The port of the app | `4700` |
| `HARNESS_DATA_DIR` | The folder for saved work | `data` |
| `FAKE_MODEL_SCENARIO` | Makes the fake model fail on purpose. The names are in `src/server/providers/fake/fake.ts` | `normal` |

The agents' instructions are in `roles/`. Restart the app after you change them.

## Where things are

| Folder | Content |
|---|---|
| `roles/` | Who is on the team, their limits and their instructions |
| `src/server/` | The event log, the agent loop, the tools and the workflow |
| `src/server/providers/` | One folder for each cloud provider and the fake model: its code, and `models.json` with its models, prices and limits |
| `src/server/engines/` | One folder for each engine on this computer: its code, and `engine.json` with what it needs. `limits.json` holds what we ask of them all |
| `src/shared/` | The events, and the view that the server and the screen both build from them |
| `src/web/` | The screen: the office, the conversation, the settings and the microphone |
| `data/` | Your saved work and settings. It stays on this computer and out of git |
