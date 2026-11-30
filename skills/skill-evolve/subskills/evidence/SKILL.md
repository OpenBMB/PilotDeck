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

Do not turn a model's explanation into a fact. Keep source session and subtask ids beside every claim. Do not write a skill in this stage.
