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

Do not modify an existing installed skill. The draft is a candidate until evaluation completes.
