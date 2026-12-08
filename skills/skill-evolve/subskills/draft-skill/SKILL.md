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

Use `distill` when the evidence contains a successful accepted behavior. Use `diagnose` when the evidence is a failure or correction and the draft must prevent a specific transferable mistake. The draft must contain a single-line `name` and `description`, reusable rules traced to user corrections or preferences, inputs, outputs, workflow, and reasons. Remove secrets, personal data, one-off titles, file names, numbers, and answer content. Use one to three recoverable requests as cases; include checkable criteria and save long inputs under `inputs/`.

The workflow must make the agent:

1. establish an evidence ledger separating observed facts, marked inferences, and
   unknowns;
2. trace the smallest relevant caller/callee slice and identify the local decision,
   mutation boundary, returned value, and failure or exit behavior;
3. inspect later request, projection, consumer, or serialization boundaries before
   declaring an early construction point a hard limitation;
4. answer current behavior before proposing a local implementation direction;
5. lock requested scope and preserved behavior before editing;
6. implement the smallest change satisfying the request; and
7. run a focused verification plan that distinguishes executed evidence from a
   proposed check.

Do not turn a correction into a fixed answer, keyword trigger, source-specific
recipe, or broad redesign rule. A candidate fails drafting review if it encourages
unrequested behavior changes, treats an inference as fact, or reports an unexecuted
check.

Do not modify an existing installed skill. The draft is a candidate until evaluation completes.
