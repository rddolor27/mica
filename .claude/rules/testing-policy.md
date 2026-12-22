# Testing: features first, tests only when asked

- **Don't write or run automated tests** (unit, integration, end-to-end, mocks, fixtures) unless the owner asks in this session. The guard blocks them until the owner types `#allow-tests` or asks plainly. Then test only what was asked.
- **Agent evals count as tests,** and they also cost API money. Run them only when the owner asks (agent-evals skill).
- **Check by running it instead** (verify skill): build, start the app, do the thing the change is for, read the event log.
- **Checks on real models cost money.** Use the cheapest model that can show the behaviour, keep the input short, and say in the report how many calls you made.
- **A fake model is a feature, not a test.** A provider that replays scripted answers lets the owner see the loop and the office work without spending anything. Build it like any other provider.
- **Say what you couldn't check,** and list the steps for the owner.
