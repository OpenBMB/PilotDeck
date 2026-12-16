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

Descriptions are routing contracts, not summaries. Require each candidate
description to identify a concrete technical action and a bounded scenario. Check
trigger words against every available and newly drafted skill; broad terms such
as `verification`, `evidence`, `workflow`, or `implementation` alone are
insufficient. If two skills would be selected for the same request, merge them or
narrow one description and rule set before drafting. Do not split one defect into
separate reporting, honesty, and verification skills.

A merge may change only the listed sections. An unrelated skill is immutable. A built-in skill uses `override` and must be written at user level. In interactive mode, stop with `status: needs-input` until the user approves the plan.
