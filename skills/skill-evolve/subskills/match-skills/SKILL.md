---
name: skill-evolve-match-skills
description: Identify related existing skills and define a bounded create, merge, override, or unrelated decision.
---

# Match Existing Skills

Read `<available-skills>` from the current context and the selected subtasks. Compare goal, trigger, inputs, outputs, and user rules. For every task type write one row in `<work>/skill-plan.md`:

```text
action: new | merge | override | unrelated
relatedSkill: name or none
overlap: concrete sections or rules
conflicts: concrete conflicts or none
allowedScope: exact files and sections
```

A merge may change only the listed sections. An unrelated skill is immutable. A built-in skill uses `override` and must be written at user level. In interactive mode, stop with `status: needs-input` until the user approves the plan.
