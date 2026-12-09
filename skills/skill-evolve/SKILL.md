---
name: skill-evolve
description: Distill reusable, verified skills from past PilotDeck conversations using stage-level causal attribution, model capability profiling, library deduplication, and non-blocking mock evaluation.
---

# Skill Evolve

Extract durable, high-quality skills from past conversations. When errors occur or user corrections are made, analyze trajectories to resolve context and model mismatches:
- Anchor skills around **recurring mid-task stages** (defined by observable entry states).
- Use **deterministic read-log attribution** to decouple trigger updates from body updates.
- Profile model capability limits to prevent authoring unexecutable steps.
- Eliminate library bloat via explicit matching and deduplication.
- Verify through isolated, non-side-effecting mock tests without statistical deadlocks.

```bash
SKILL_ROOT={{SKILL_ROOT_SHELL}}
SESSIONS="$SKILL_ROOT/scripts/sessions.mjs"
```

Create `<project root>/.pilotdeck/skill-evolve/<YYYYMMDD-HHmmss>/` as `<work>`.

---

## Evolution Pipeline

Run the 7 decoupled subskills in sequence:

### Step 1: Select High-Value Sessions
Run `subskills/select-sessions/SKILL.md`.
- Inspect available sessions with `sessions.mjs list`.
- Score candidate sessions based on user corrections (+3), task recurrence (+3), and input recoverability (+2).
- Produce `<work>/candidates.md`. In interactive mode, ask for quick user confirmation.

### Step 2: Extract Stages & Diagnostic Evidence
Run `subskills/extract-stages-evidence/SKILL.md`.
- Segment conversation trajectories into at most 5 capability-coherent mid-task stages anchored by **observable entry states**.
- Locate the decisive failing step $t^*$ and inspect read logs before $t^*$.
- Contrast negative and positive trajectories and extract user corrections.
- Output structured evidence cards under `<work>/evidence/<slug>.md`.

### Step 3: Maintain Student Capability Profile
Run `subskills/profile-student/SKILL.md`.
- Aggregate model weaknesses from diagnostic notes into `<work>/student-profile.md`.
- Isolate verified capabilities, blindspots, and step authoring guards.

### Step 4: Skill Library Matching & Attribution Decision
Run `subskills/attribute-decision/SKILL.md`.
- Compare stage entry states against existing `<available-skills>`.
- Apply deterministic routing based on read logs before $t^*$:
  - No existing skill $\to$ **`NEW`**
  - Exists, but not opened before $t^*$ $\to$ **`REVISE_TRIGGER`** (freeze body, update `When to use`)
  - Exists, opened but failed/corrected $\to$ **`REVISE_BODY`** (freeze trigger, update `Steps`)
  - Redundant or minor variant $\to$ **`MERGE_DEDUP`**
  - Persistent multi-round failure $\to$ **`DEPRECATE`**
  - Non-stage format issues $\to$ **`UPDATE_GLOBAL_CONVENTIONS`**
- Output `<work>/decision.md`.

### Step 5: Draft & Evolve Skills
Run `subskills/draft-evolve/SKILL.md`.
- Condition on `<work>/student-profile.md` to guarantee step feasibility.
- Enforce the Four-Part Step Contract:
  *"When `<condition>`, do `<action>`; verify `<signal>`; if fails, `<fallback>`."*
- Mask session-specific literals into placeholders.
- When updating triggers, inspect surrounding catalog entries to avoid keyword overlap.
- Write `<work>/<slug>/v1/SKILL.md` and test cases in `<work>/<slug>/cases.md`.

### Step 6: Mock Evaluation
Run `subskills/mock-eval/SKILL.md`.
- Run single-arm verification inside an isolated sandbox (`<work>/sandbox/`).
- Enforce no external side effects (no real git pushes, no external writes).
- Verify compliance with user corrections and absence of data leakage.
- Allow at most one quick patch if minor issues are found. Output `<work>/<slug>/eval-report.md`.

### Step 7: Install & Report
Run `subskills/install-skill/SKILL.md`.
- In interactive mode, show a concise diff/summary table for user confirmation.
- Create timestamped backups under `<work>/backup/<slug>/` before overwriting any existing skill.
- Install approved candidates to user (`~/.pilotdeck/skills/`) or project directories.
- Write `<work>/install-report.md`.
