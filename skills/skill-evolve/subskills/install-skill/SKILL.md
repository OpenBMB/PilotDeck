---
name: skill-evolve-install-skill
description: Install an evaluated skill or bounded merge with backups, confirmation, and an auditable report.
---

# Install Skill

Read `skill-plan.md`, `decision.md`, `evaluation.md`, and `curation.md`. Install only the exact chosen version and only actions approved by the decision and curation artifacts. Never install or update a candidate whose `evaluation.md` recorded `ceiling`, `unchanged`, `tie`, `no observed gain`, or failed the executable workspace lift gate; skip it and record the rejection reason in `install-report.md`. Before a merge, copy the current `SKILL.md` to `<work>/backup/<slug>/SKILL.md`. Apply only the sections listed in `allowedScope`; reject the operation if the diff escapes that scope.

New skills go to `${PILOT_HOME:-~/.pilotdeck}/skills/<slug>/SKILL.md` or the project-level `.pilotdeck/skills/<slug>/SKILL.md` selected by the user. A built-in override always goes to the user level. Existing-skill replacement or merge requires explicit confirmation even in auto mode.

Write `<work>/install-report.md` with installed paths, backup paths, chosen versions, pass rates, confirmation, and `status: complete`. If installation is declined, write `status: skipped` and preserve all drafts.

For an explicitly authorized isolated experiment, a new candidate may be adopted only into that experiment's project skill directory. Record this as experimental adoption, separately from user acceptance or global installation. Verify the installed body equals the evaluated body and stop once `install-report.md` is written — do **not** run an extra post-install reuse subagent loop inside offline headless evolution, because the outer benchmark suite executes independent held-out evaluation. Installation alone is not reuse, and a single reuse is not generalization.
