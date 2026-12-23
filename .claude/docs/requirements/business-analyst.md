# Business analyst: requirements

Status: answers 1 to 5 and 8 confirmed by the owner, 23 December 2026. Answers marked "assumed" need the owner's yes.

## Goal

The owner says what they want in their own words. The business analyst understands it and turns it into clear requirements. The owner never has to write in a special format.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Who does the owner talk to first? | The business analyst. Its job is to understand the owner | Owner |
| 2 | How does the owner give an idea? | Types or speaks | Owner |
| 3 | What if something is unclear? | The analyst says what it understood, then asks up to four short questions with suggested answers | Owner |
| 4 | What does the result look like? | One short, plain page | Owner |
| 5 | Which API keys exist now? | None yet. We build with a fake model first | Owner |
| 6 | Is spoken text sent straight away? | No. It appears in the text box, and the owner can fix it before sending | Assumed |
| 7 | Where does speech become text? | On this computer. The recording is deleted after that | Assumed |
| 8 | Which language? | English for typing, speaking and the document | Owner |
| 9 | Does the owner approve a plan first? | Not for this job. Approving the requirements is the approval | Assumed |

## How it goes

1. The owner types or speaks. Long, messy and repeated text is fine.
2. The orchestrator passes the exact words to the analyst. It doesn't shorten or rewrite them.
3. The analyst answers with "This is what I understood", then its questions.
4. The owner answers, corrects it, or says "you decide".
5. The analyst writes the requirements. It may search the web when it needs a fact, and it gives the source.
6. QA compares the page with the owner's words and answers. It looks for missing points, invented points and points nobody can check. A fail goes back to the analyst with reasons, at most twice. If the analyst thinks QA is wrong, it keeps the page and gives its reason. The owner sees both and decides.
7. The owner approves the page or says what is wrong. The analyst changes only that. If the correction is unclear, it asks first.

## What is on the page

| Part | Content |
|---|---|
| Goal | One or two sentences |
| Who it is for | The people who will use it |
| It must | Numbered requirements. Each has "Done when", and either the owner's words behind it or the mark "Assumed" |
| Not included | What was left out, and why |
| Still open | Questions without an answer |

## Acceptance criteria

Checked with the fake model on 23 December 2026: the points with a mark. The others need a real model or a real voice.

**Understanding**
- [ ] The owner's first message about this project, pasted unchanged, gives a summary with all of these: local models, API keys for other models, a main orchestrator, a business analyst, QA, an office view, the owner as overseer, and using open-source projects as a base.
- [x] Every requirement shows the owner's words behind it or is marked "Assumed". None appears from nowhere.
- [ ] When the owner says two things that conflict, the analyst asks. It doesn't choose silently.
- [x] When the owner corrects one point, the rest of the page stays the same.
- [ ] A clear idea gets few questions or none. It never asks what the owner already said.

**Speaking**
- [ ] The owner presses the microphone, speaks, and sees the text in the box before anything is sent.
- [ ] Speech to text works with the internet off.
- [x] If the microphone or the speech model fails, a clear message appears and typing still works. (Checked with pretend speech, not with a real microphone.)

**Control**
- [x] The office shows the analyst reading, thinking, writing, and "needs you" while a question waits.
- [x] The owner can close the app while a question waits and continue later.
- [x] Stop works at every step, and the cost so far is visible.
- [x] The full flow runs with the fake model, without a key and without cost.

## Build order

1. The typed chat and the full flow with the fake model. **Done.**
2. Real models with spending limits. **Built, not yet used with a real key.** Claude, OpenAI, Gemini, DeepSeek and local models through Ollama can be chosen in Settings. The "Understanding" criteria can be judged only with a real model, because a fake model understands nothing.
3. The microphone. **Built, not yet tried with a real voice.**
4. The pixel office for these three roles. **Done.**
5. Web search for the analyst. **Built for Claude and OpenAI, not yet used with a real key.** Details: `analyst-web-search.md`.
6. A plan from the approved requirements. **Built, not yet used with a real key.** Details: `plan-from-requirements.md`.

## Out of scope

Attached files, other roles, carrying out the approved plan, phone access, and a conversation where the analyst speaks back.

## Speech to text

- **Built now:** Chrome's own speech recognition, only in the mode that stays on this computer. The app never uses the mode that sends audio to a web service. The owner downloads the English speech pack once, with a button.
- **If that isn't good enough:** whisper.cpp is the next candidate. Its small model needs about 852 MB of memory and runs on the processor ([README copy](https://sources.debian.org/src/whisper.cpp/1.8.2%2Bdfsg-2/README.md)). Check the licence and the languages at the original project, and measure the speed on this computer.
- **Why it can change:** browsers send audio to a web service by default ([MDN](https://developer.mozilla.org/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API)), and the mode that stays on the computer is still [experimental](https://developer.mozilla.org/docs/Web/API/SpeechRecognition/processLocally).
