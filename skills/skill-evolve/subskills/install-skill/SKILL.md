---
name: skill-evolve-install-skill
description: Safely install evaluated skills into user or project skill libraries with automated backups, byte-for-byte verification, and auditable install receipts.
---

# Install Skill

Read `<work>/decision.md`, `<work>/<slug>/eval-report.md`, and the approved `<work>/<slug>/v{k}/SKILL.md` files.

## 1. Strict Install Gate

Install ONLY candidates whose `eval-report.md` recorded **`Final Status: PASSED`** (passing BOTH Phase A Recall/Precision AND Phase B Adherence with zero-edit paralysis check passed and zero leakage). Skip any `REJECTED` candidate and record the rejection reason in `<work>/install-report.md`. Installing 0 skills is valid if no candidate cleared the gate.

## 2. Installation Target Resolution

- **Headless Auto / Isolated Experiment Mode**: Install to `<project_root>/.pilotdeck/skills/<slug>/SKILL.md`.
- **Interactive Mode**: Let the user choose between `${PILOT_HOME:-~/.pilotdeck}/skills/<slug>/SKILL.md` (user-level default) and `<project_root>/.pilotdeck/skills/<slug>/SKILL.md` (project-level). Built-in skills are read-only; overrides always go to user level.

## 3. Backup & Byte-for-Byte Verification

Before modifying, replacing, merging, or deleting any existing installed skill:
1. Create `<work>/backup/<slug>/`.
2. Copy the current `SKILL.md` to `<work>/backup/<slug>/SKILL.md`.
3. After writing the approved `v{k}/SKILL.md`, verify byte-for-byte equality (`cmp`) between the evaluated file and the installed file.

## 4. Install Receipt & Clean Stop

Write `<work>/install-report.md` listing installed/updated/deprecated/rejected skills, target paths, backup paths, Phase A/B pass rates, and `status: complete` (or `status: skipped` if 0 skills installed). Update `<work>/run.md` to `status: complete`.

In headless auto / offline experiments, **stop immediately** after writing `<work>/install-report.md` — do NOT launch extra post-install reuse subagent loops, because the outer benchmark suite runs independent held-out evaluation.
