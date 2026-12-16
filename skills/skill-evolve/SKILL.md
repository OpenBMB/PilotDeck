---
name: skill-evolve
description: Distill reusable, verified skills from past PilotDeck conversations using 7-step stage-level causal attribution, student capability profiling, deterministic read-log revision, and two-phase recall+adherence mock evaluation.
---

# Skill Evolve (7-Step Paper Pipeline)

`pipeline: 7-step-paper`

Extract durable, high-leverage skills from past conversations. Resolve both **context mismatch** (opening recall) and **model mismatch** (step adherence):
- Anchor skills around **recurring mid-task stages** defined by **observable entry states** (never hindsight root causes).
- Use **deterministic read-log attribution** to decouple trigger updates (`REVISE_TRIGGER`) from body updates (`REVISE_BODY`).
- Maintain a **student capability profile** (read by authors, never by diagnosis) to keep cues and steps within the executing model's reach.
- Eliminate library bloat via explicit matching, deduplication, and a run-wide cap of 1–5 high-precision skills.
- Verify both **Recall/Precision** and **Adherence** through a two-phase cascading `mock-eval` (Catalog Routing Probe + Natural-First Executable Sandbox) without statistical deadlocks.

```bash
SKILL_ROOT={{SKILL_ROOT_SHELL}}
SESSIONS="$SKILL_ROOT/scripts/sessions.mjs"
```

Create `<project root>/.pilotdeck/skill-evolve/<YYYYMMDD-HHmmss>/` as `<work>` and initialize `<work>/run.md`:

```md
---
kind: evolution-run
pipeline: 7-step-paper
version: 2
mode: auto
stage: select-sessions
status: running
---
```

Update `<work>/run.md` as each step completes and set `status: complete` once `<work>/install-report.md` is written. When creating multiple small Markdown or fixture files, batch them in parallel tool calls or a single shell command.

---

## Evolution Pipeline (7 Steps)

Run the 7 decoupled subskills in sequence:

### Step 1: Select High-Value Sessions
Run `subskills/select-sessions/SKILL.md`.
- Inspect available sessions with `node "$SESSIONS" list --all --limit 50`.
- Score candidate sessions by user corrections (+3), task recurrence (+3), and input recoverability (+2).
- Produce `<work>/candidates.md`. In interactive mode, ask for quick confirmation; in headless auto mode, proceed directly.

### Step 2: Extract Stages & Diagnostic Evidence
Run `subskills/extract-stages-evidence/SKILL.md`.
- Segment conversation trajectories into at most 5 capability-coherent mid-task stages anchored by **observable entry states**.
- Locate the decisive failing step $t^*$ and inspect read logs strictly before $t^*$.
- **Diagnosis Isolation**: Do NOT read `student-profile.md` during Step 2.
- Output `<work>/stages.md` and `<work>/evidence/<slug>.md`.

### Step 3: Maintain Student Capability Profile
Run `subskills/profile-student/SKILL.md`.
- Aggregate durable model weaknesses from `<work>/evidence/*.md` into `<work>/student-profile.md` (and persist to `<project root>/.pilotdeck/skill-evolve/student-profile.md`).
- Isolate verified capabilities, recurring blindspots, and authoring guards.

### Step 4: Skill Library Matching & Attribution Decision
Run `subskills/attribute-decision/SKILL.md`.
- Compare stage entry states against existing `<available-skills>`.
- Apply deterministic routing based on read logs strictly before $t^*$:
  - No existing skill -> **`NEW`**
  - Exists, not opened before $t^*$ -> **`REVISE_TRIGGER`** (freeze body, rewrite `description` / `When to use`)
  - Exists, opened before $t^*$ but failed/corrected -> **`REVISE_BODY`** (freeze trigger, rewrite `Steps` / `Do not use when`)
  - Redundant or minor variant -> **`MERGE_DEDUP`**
  - Persistent multi-round failure -> **`DEPRECATE`**
  - Non-stage format issue -> **`UPDATE_GLOBAL_CONVENTIONS`**
- Output `<work>/decision.md`.

### Step 5: Draft & Evolve Skills
Run `subskills/draft-evolve/SKILL.md`.
- Condition on `<work>/student-profile.md`.
- Enforce prefix-grounded observable triggers (no hindsight root causes), the Four-Part Step Contract, de-pollution, and the **Action-First Anti-Paralysis** rule.
- Write `<work>/<slug>/v{k}/SKILL.md` and `<work>/<slug>/cases.md` (containing BOTH Positive Recall / Negative Exclusion routing cases and Natural-First execution cases).

### Step 6: Two-Phase Mock Evaluation (Recall + Adherence)
Run `subskills/mock-eval/SKILL.md`.
- **Phase A (Catalog Routing Probe)**: Test Positive Recall and Negative Exclusion against the real catalog view (`name` + `description` only, no bodies, no path hints).
- **Phase B (Natural-First Executable Sandbox)**: Run realistic prompts in an isolated sandbox with the skill installed in `.pilotdeck/skills/` (no forced path prompt); verify natural opening, local fail-before-fix executable tests, zero-edit paralysis check, and zero leakage.
- Apply deterministic single-part revision (`REVISE_TRIGGER` on recall miss; `REVISE_BODY` on adherence failure; at most 2 revisions).
- Output `<work>/<slug>/eval-report.md`.

### Step 7: Install & Report
Run `subskills/install-skill/SKILL.md`.
- Install only candidates that passed BOTH Phase A (Recall/Precision) and Phase B (Adherence).
- Back up any overwritten skill to `<work>/backup/<slug>/SKILL.md`.
- In headless auto / isolated experiments, install to `<project root>/.pilotdeck/skills/<slug>/SKILL.md`, verify byte-for-byte equality, write `<work>/install-report.md`, and stop (do not run redundant post-install reuse loops).
