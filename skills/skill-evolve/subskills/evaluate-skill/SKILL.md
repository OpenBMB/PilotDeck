---
name: skill-evolve-evaluate-skill
description: Test a drafted skill on recoverable historical requests, revise failed drafts, and record an auditable result.
---

# Evaluate Skill

For each case, read the paired `behavior-eval.md` and start fresh general-purpose subagents when another version is needed. The baseline subagent must not read the draft; the with-skill subagent reads it and returns the complete deliverable. Use the same written-only or user-authorized isolated-artifact execution mode for both, as defined in `subskills/behavior-eval/SKILL.md` relative to the top-level skill directory. No external actions are permitted. Check every criterion in `cases.md` against both outputs.

Treat evaluation as absolute acceptance, not a comparison to the model's self-reported confidence. Check trigger selection, required steps, output constraints, user corrections, and absence of task-specific answer leakage. Run at most three versions. If the case lacked background, fix the case only. If the draft was vague or wrong, write the next version and rerun all cases for that task type. Keep the version with the most passed criteria, preferring the shorter version on a tie.

Write `<work>/<slug>/evaluation.md` with version, case results, baseline and with-skill criterion counts, paired delta, failure category (`misread`, `missing_step`, `wrong_trigger`, `contradicted`, `unrelated`, or `insufficient_input`), chosen version, and `status: complete` only when the chosen version is ready for confirmation. A later correction invalidates the result and requires a new version.
