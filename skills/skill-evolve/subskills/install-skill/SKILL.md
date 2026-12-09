---
name: skill-evolve-install-skill
description: Safely install evaluated skills into user or project skill libraries with automated backups, diff confirmations, and install receipts.
---

# Install Skill

Read the approved skill candidates from `<work>/<slug>/v{k}/SKILL.md`, `<work>/decision.md`, and evaluation reports from `<work>/<slug>/eval-report.md`.

Install the finalized skills cleanly into the appropriate PilotDeck skill directory.

## 1. Installation Target Resolution

Allow the user to choose between:
- **Global User Skills (Default)**: `${PILOT_HOME:-~/.pilotdeck}/skills/<slug>/SKILL.md` (active across all projects).
- **Project-Specific Skills**: `<project_root>/.pilotdeck/skills/<slug>/SKILL.md` (active only in the current project).

Built-in skills in PilotDeck are read-only. An override to a built-in skill is always installed at the user level with the exact same slug.

## 2. Backup Guarantee

Before modifying, replacing, or merging into any existing installed skill:
1. Create directory `<work>/backup/<slug>/`.
2. Copy the current version of the existing `SKILL.md` to:
   `<work>/backup/<slug>/SKILL.md.bak_<timestamp>`

Never overwrite an existing skill without an explicit backup.

## 3. Installation Execution

- **For `NEW` skills**:
  Create the target directory and write `SKILL.md`.
- **For `REVISE_TRIGGER` / `REVISE_BODY` / `MERGE_DEDUP`**:
  Apply the evaluated version directly to the target path.

## 4. Install Receipt & Reporting

Write `<work>/install-report.md`:

```markdown
# Installation Report

## Completed Actions
- **`git-conflict-resolution`**:
  - Type: `NEW`
  - Target: `~/.pilotdeck/skills/git-conflict-resolution/SKILL.md`
  - Backup: None
  - Status: Installed
- **`python-venv`**:
  - Type: `REVISE_TRIGGER`
  - Target: `~/.pilotdeck/skills/python-venv/SKILL.md`
  - Backup: `<work>/backup/python-venv/SKILL.md.bak_20261209_164000`
  - Status: Updated

## Notice to User
The newly evolved skills and triggers will take effect starting from the next conversation turn.
```

Present a concise summary table of installed skills and backup paths to the user.
