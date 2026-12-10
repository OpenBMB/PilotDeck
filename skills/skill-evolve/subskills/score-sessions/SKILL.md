---
name: skill-evolve-score-sessions
description: Rank PilotDeck conversations by their value for extracting reusable user-specific skills.
---

# Score Sessions

Read the run contract and the persistent `<project root>/.pilotdeck/skill-evolve/feedback-ledger.md` when it exists. Use prior successful reuse and repeated corrections as additional signals; missing usage is unknown.

Use:

```bash
node "<SKILL_ROOT>/scripts/sessions.mjs" list --all --limit 100
```

For each eligible session, inspect the readable transcript when needed. Score evidence, not guesses. Preserve `sessionId` and `runner` in every row:

- explicit user corrections: +3 each, capped at 9;
- repeated task or preference across sessions: +3;
- a concrete input and accepted result: +2;
- a retry or revision that exposes a preference: +2;
- incomplete transcript or unresolved result: -2;
- external side effects: -2 as a test-source penalty.

Read the structured ledger fields `reuseCount`, `correctionCount`, `forcedReadPass`, `naturalSelectionPass`, and `runner`. Add positive weight only for repeated successful reuse; add negative weight for repeated user correction or regression; keep unknown or unobserved usage at zero. Never count the same `sessionId` twice.

Write `<work>/candidates.md` with one row per candidate, score, evidence, and source session. Mark sessions with no recoverable text as `ineligible`. Do not select the final scope here.
