---
name: office-view
description: "Build or change the office where agents are seen working: desks, characters, activity, speech bubbles, approvals, clicking an agent. Use for anything about the visual office, animations, layout or its art."
---

# The office view

The office answers three questions at a glance: who is working, on what, and who needs me. The owner chose 2D pixel art in the browser: each project is a building and each idea is a floor with its own team (`.claude/docs/PRODUCT.md`).

## Steps

1. **Turn events into a state in one place,** apart from drawing. The state for one agent: activity, task title, waiting for the owner or not, problem or not. Drawing reads only this.
2. **Map activities, with few kinds:**

   | From the event log | The character |
   |---|---|
   | no open run | at its desk or in the break area, resting |
   | model called, no answer yet | thinking |
   | a reading or searching tool runs | reading, or at the bookshelf |
   | a writing tool runs | typing |
   | a task is handed over | walks to the other desk, or a note flies over |
   | an approval or a question is open | stands with a clear bubble: **needs you** |
   | waiting for another task | waiting, in a calm pose |
   | the run failed or hit a limit | a warning sign that stays until it's seen |
   | the deliverable is saved | a short "done" moment, then rest |

3. **Make "needs you" the loudest thing on the screen.** It must be visible when zoomed out and at the edge. It also appears in a plain list.
4. **Click a character to see the truth:** the role, the task, the last steps, the cost so far, Stop, and the full run.
5. **Smooth it without lying.** Tools can finish in milliseconds. Hold an activity for about a second so it can be seen, and skip the ones in between. The details panel always shows the exact events.
6. **Offer a plain list view with the same data.** It works with a keyboard and a screen reader, and when the graphics fail. Don't use colour alone. Respect the system's "reduce motion" setting.
7. **Keep it cheap.** Draw only when something changes or moves, and pause when the window is hidden. The graphics card is also needed for local models.
8. **Save the layout as data:** desks, walls, who sits where. A new role gets a free desk by itself.
9. **Record the art's licence** before you add it (borrow-code skill). Start with simple placeholder shapes.

## Pitfalls

- **Fake work.** Random typing makes the office useless, because the owner can't trust it. No event, no activity.
- **Movement that delays work.** The agent never waits for its character to arrive.
- **A character per run.** A character is an agent and stays. Parallel runs of one role show as helpers beside its desk.
- **Building the office first.** It needs the event log. Without events there is nothing true to show.
- **Too many states.** If the owner can't name the pose, merge it with another.
- **The office as the only control.** Everything it can do is also possible from the list.

## Done when

- [ ] A run on the fake provider goes through every state in the table.
- [ ] The office and the event log agree at each step.
- [ ] A person who has never seen it can say who needs attention within five seconds.
- [ ] With ten agents active, the window stays smooth. When it is hidden, it uses almost nothing.
