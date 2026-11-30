---
name: skill-evolve-attribution-decision
description: Attribute observed skill gaps to a bounded action and create an auditable evolution decision.
---

# Attribution and Decision

Read `evidence/*.md`, `skill-plan.md`, and existing-skill usage facts. For each task type distinguish:

- `keep`: evidence does not implicate the skill;
- `revise`: the skill has a concrete missing step, wrong trigger, or misread;
- `delete`: the skill is harmful or has no transferable value;
- `add`: the capability is absent;
- `split`: one draft contains independent capabilities;
- `replace`: the strategy is wrong and cannot be repaired locally;
- `insufficient-evidence`: the input cannot support a causal claim.

Write `<work>/decision.md` with one complete row per task type, source evidence, cause, action, remaining checks, and the exact allowed scope. `insufficient-evidence` must not delete a skill or create a confident corrective rule.
