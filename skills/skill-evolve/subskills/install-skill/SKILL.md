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

## 3. Backup, Frontmatter Gate & Byte-for-Byte Verification

1. Before modifying, replacing, merging, or deleting any existing installed skill, create `<work>/backup/<slug>/` and copy the current `SKILL.md` there.
2. Write the approved `<work>/<slug>/v{k}/SKILL.md` (and copy `<work>/<slug>/v{k}/references/` if present) to the resolved target skill directory.
3. Run the verification CLI for **every** installed skill (both `NEW` and updated) and record its JSON output (`"ok": true`) in `<work>/install-report.md`. For an updated skill, pass the exact comma-separated `Allowed Scope` recorded for that candidate in `<work>/decision.md`; do not omit it:
   ```bash
   node "$VERIFY" [--before <backup>] --after <installed> --evaluated <work>/<slug>/v{k}/SKILL.md --segments <work>/segments.json [--allowed-scope "<Allowed Scope>"]
   ```
   For `NEW`, omit `--before` and `--allowed-scope`. Scope entries use plain heading labels or paths such as `Steps` and `Protocol > Fallbacks`; the verifier also accepts Markdown-prefixed forms such as `## Protocol > ### Fallbacks`. This enforces **byte-for-byte equality**, **valid single-line YAML frontmatter** (`---` with single-line `name:` and `description:`, no `>-` or `|` block scalars), **non-dangling `references/` files**, and **D7 full-chunk `<work>/segments.json` coverage**. If verification returns `"ok": false`, fix the candidate or missing segments (and re-copy byte-for-byte) until `node "$VERIFY"` exits 0 before finishing.

## 4. Install Receipt & Clean Stop

Write `<work>/install-report.md` listing installed/updated/deprecated/rejected skills, target paths, backup paths, Phase A/B pass rates, and `status: complete` (or `status: skipped` if 0 skills installed). Update `<work>/run.md` to `status: complete`.

In headless auto / offline experiments, **stop immediately** after writing `<work>/install-report.md` — do NOT launch extra post-install reuse subagent loops, because the outer benchmark suite runs independent held-out evaluation.
