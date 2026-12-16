---
name: skill-evolve-draft-skill
description: Write a reusable skill and real test cases from extracted subtasks while removing task-specific answers and sensitive data.
---

# Draft Skill

For one approved task type, read its evidence and decision, then write:

```text
<work>/<slug>/v1/SKILL.md
<work>/<slug>/cases.md
```

Use `distill` when the evidence contains a successful accepted behavior. Use `diagnose` when the evidence is a failure or correction and the draft must prevent a specific transferable mistake. The draft must contain a single-line `name` and `description` (explicitly naming both a narrow positive trigger "Use when..." and a negative exclusion "Do not use for..."), a compact set of reusable rules, inputs, outputs, an implementation order, common traps, and a minimum executable verification assertion. Remove secrets, personal data, one-off titles, file names, numbers, and answer content. Keep the body focused and typically 150–350 words; omit generic engineering advice already supplied by the orchestrator. Use one to two high-signal recoverable requests as cases; for any coding, debugging, refactoring, or runtime-contract skill, specify a lightweight disposable workspace fixture (1–3 small files + a fast local failing test, < 2s) under `fixtures/` and do NOT spoil the hidden defect or rule inside the user request prompt. When creating multiple small draft or fixture files, batch them in parallel tool calls or a single shell command instead of one file per turn.

Apply action-first rules: when the request gives a clear implementation direction
and local code plus tests are available, inspect the smallest relevant slice, make
the minimal viable edit, and run a focused test. Mark inaccessible external
context as a limitation or follow-up; do not stop at zero edits just because an
unknown remains. Ask before proceeding only for a materially ambiguous goal or an
irreversible external side effect. Use a fast edit-test loop and do not generate
unrequested evidence ledgers, scope-lock templates, or large scaffolding.

Do not turn a correction into a fixed answer, keyword trigger, source-specific
recipe, or broad redesign rule. A candidate fails drafting review if it encourages
unrequested behavior changes, treats an inference as fact, reports an unexecuted
check, causes analysis paralysis, or duplicates another skill's trigger and rules.

Do not modify an existing installed skill. The draft is a candidate until evaluation completes.
