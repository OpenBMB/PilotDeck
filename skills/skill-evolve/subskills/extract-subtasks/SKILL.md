---
name: skill-evolve-extract-subtasks
description: Extract reusable task units, corrections, preferences, outcomes, and side effects from selected PilotDeck transcripts.
---

# Extract Subtasks

For each session in `scope.md`, run `sessions.mjs read <sessionId>` and have a fresh general-purpose subagent report:

- original request;
- input and relevant background;
- every correction or preference;
- accepted result;
- skills used;
- external actions.

Write `<work>/subtasks.md` with stable ids such as `<session-id>#subtask-1`. Mark each subtask `eligible: false` when its test would require sending, pushing, deleting, publishing, or another external action. Do not invent missing inputs. Group only after every selected transcript has been inspected.
