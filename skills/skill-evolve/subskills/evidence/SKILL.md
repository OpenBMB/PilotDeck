---
name: skill-evolve-evidence
description: Package selected conversation subtasks into bounded evidence for skill writing and evaluation.
---

# Evidence

For each task type, read the relevant `subtasks.md` entries and source transcripts. Write `<work>/evidence/<slug>.md` with:

- task goal, constraints, input, and expected output;
- successful behavior and accepted result;
- failed behavior, user corrections, and preferences;
- existing skill and usage facts, when available;
- external actions excluded from test cases;
- unknown or missing evidence, stated explicitly.

For every material claim, add an evidence label: `observed`, `inferred`, or `unknown`.
For `observed`, cite the source session, transcript turn, file/tool output, or test
result. For `inferred`, state the assumption and smallest confirming check. For
`unknown`, record why evidence is unavailable and do not supply a likely value.
Keep current behavior, proposed behavior, and verification plan in separate sections.
Do not treat a model explanation, suggested patch, or successful entry-point dispatch
as runtime proof. Keep source session and subtask ids beside every claim. Do not write
a skill in this stage.
