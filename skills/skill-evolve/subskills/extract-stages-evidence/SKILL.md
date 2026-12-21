---
name: skill-evolve-extract-stages-evidence
description: Partition selected session transcripts into capability-coherent mid-task stages, diagnose failure causes, locate decisive failing step t*, and package positive/negative trajectories into evidence cards.
---

# Extract Stages & Evidence

Read `<work>/segments.json` and `<work>/segments.md` (already validated by `validate-segments.mjs` with `"ok": true`). When you need exact tool arguments or raw outputs around a candidate failing turn `failing_step`, zoom into that narrow slice via `node "$SESSIONS" read <sessionId> --source auto --turns <start>-<end> --tool-chars 1200`. **Never** write custom Python/Node transcript-parsing scripts.

Across **all segments from all sessions** (especially segments with `success: false` or user corrections), perform strict failure diagnosis, map each segment into an append-only **`SubtaskType` registry (`<work>/subtask-types.md`)**, and package structured evidence.

**Diagnosis Isolation Rule**: Do NOT read `student-profile.md` during this step so each round's diagnosis stays independent of prior profiles.

## 1. Stage Segmentation (Domain-Mechanism Stage Anchoring)

Do not anchor skills only at the whole-task level (whole-task descriptions only match task start and miss mid-task issues). Organize around **recurring domain-mechanism mid-task stages**:

- **Abstraction Floor (Domain-Mechanism vs. Generic Hygiene)**:
  - Every `stage` MUST anchor on a **concrete, recurring technical mechanism, data/state transformation, or operational workflow** (carrying standard domain terminology and observable structural cues).
  - **NEVER** over-abstract a technical failure into generic coding hygiene, codebase navigation, or meta-discipline (e.g., "how to edit large files", "deep codebase navigation / grep across repos", "how to read interfaces", "how to debug layers") — those lack concrete domain entry cues, crowd out real domain subsystems, and belong strictly in `student-profile.md` or `global-conventions.md` (`scope: general`), NOT as standalone skills.
- **De-Pollution ≠ De-Domain**: Strip private/session literals (repo names, absolute paths, commit hashes, project IDs, ticket numbers), but **PRESERVE** standard technical domain terms, data shapes, and mechanism invariants so catalog triggers remain recognizable.
- **Observable Entry State**: Define each stage strictly by what the agent sees BEFORE the failing step $t^*$ (e.g., visible code/data/API shapes, config surfaces, CLI errors, or concrete user request verbs). Never use time markers ("at task start"), private project names, or post-hoc root causes.
- **Goal**: General technical aim of this sub-procedure without private literals.
- **Coverage**: Cover every distinct domain-mechanism subsystem evidenced in the session pool without an arbitrary fixed count cap, enforcing **strong orthogonality** (one cohesive `SubtaskType` per technical subsystem; never duplicate the same subsystem across two overlapping stages).

## 2. Failure Diagnosis, `failing_step` Localization & `SubtaskType` Registry

For every failed segment (`success: false`) or user correction:
1. Diagnose with exact fields (from ExpeDistillation `TRIAL_FAILURE_ANALYSIS`):
   - **`reason`**: concrete observed failure cause;
   - **`failing_step` ($t^*$)**: single integer turn number (`1..total_turns`) where the trial went decisively wrong (must fall inside one validated segment `[start, end]` in `<work>/segments.json`);
   - **`scope`**: `subtask` (belongs to a concrete domain-mechanism segment) or `general` (format error, spinning, early give-up — goes ONLY to `student-profile.md` / `global-conventions.md`, **NEVER** a skill card);
   - **`model_note`** (for Step 3 `profile-student`) and **`playbook_note`** (for `<work>/global-conventions.md`).
2. Record the **prefix steps strictly before `failing_step`** (from segment `start` to `failing_step - 1`) separately from post-hoc diagnosis — trigger authors may ONLY use pre-$t^*$ observable cues.
3. **Append-Only `SubtaskType` Registry (`<work>/subtask-types.md`) — Subsystem-Level Granularity**:
   - Map every `scope: subtask` segment into an existing `SubtaskType` (`type/NNN`: `name` + `entry_state`) or append a new `SubtaskType` when no existing type matches.
   - **Subsystem-Level Granularity Rule**: Anchor each `SubtaskType` at the **subsystem / workflow level**, NOT at single-bug, single-file, or single-tier granularity. Group multiple failure modes belonging to the same technical subsystem (e.g., unit/validation bounds, admission gating, phase ordering, payload transformation, or wiring within one subsystem) into **ONE cohesive `SubtaskType`** instead of spawning fragmented micro-types with shared prefixes.
   - Because each `SubtaskType` owns **at most ONE skill card** (`skill_id` ↔ `type/NNN`), subsystem-level granularity prevents catalog dilution structurally.
   - Write `<work>/subtask-types.md` listing every `type/NNN`, its `name`, `entry_state`, and member segments.

## 3. Evidence Packaging

For each identified stage, produce `<work>/evidence/<slug>.md` (batch multiple files in parallel or one script):

```markdown
# Evidence: <slug>

## Stage Overview
- **Name**: <verb-noun-slug>
- **Goal**: <general capability goal>
- **Observable Entry State (pre-t* only)**: <concrete cues visible before step t*>
- **Scope**: `stage` (or `general`)

## Causal Diagnostics
- **Source Session**: `<sessionId>` (Turn `<turnNumber>`)
- **Failing Step t***: Step `<N>` - `<bad action taken>`
- **Prefix Steps Before t***: `<steps from stage start to t*-1>`
- **Observed Failure Reason (post-hoc)**: `<concrete observed cause>`
- **Read Log before t***: `None` / `Opened: [<skill_name>] at step <M>`
- **Demonstrated Weakness**: `<concrete capability gap observed>`

## Trajectory Comparison
- **Negative Trajectory (Weak Behavior)**:
  - Input: `<prompt / observation at stage start>`
  - Action taken: `<error / misaligned action>`
  - Consequence: `<error output or user intervention>`
- **User Correction / Preference**:
  - Verbatim correction: `"<quoted user correction>"`
  - User preference: `"<stated preference>"`
- **Positive Trajectory (Accepted / Strong Behavior)**:
  - Recovery action: `<correct step that finally succeeded>`
  - Accepted output: `<concrete accepted result>`

## Mock-Eval & External-Protocol Contract Fixtures (Evidence-Only — Do NOT Hardcode Into Main SKILL.md)
- Re-read the decisive turn slice (`node "$SESSIONS" read <sessionId> --source auto --turns <start>-<end> --tool-chars 1200`) for every `success: false` / user-correction / defect-fix segment and record here:
  - **Observed Local API / Protocol / Payload Contracts**: `<exact method signatures, payload field shapes, ordering invariants, and backward-compatible legacy path observed in the raw turns>`
  - **Forbidden Fabrications / Regression Boundaries**: `<undocumented params/methods that must NOT be invented, and pre-existing checks that must stay green>`
- **Portability Boundary**: Keep these concrete contract symbols strictly inside `<work>/evidence/<slug>.md` for Step 6 `mock-eval` Phase B fixtures AND (when a standalone package cannot discover external host/platform contracts locally) for optional Step 5 `v{k}/references/` protocol reference files — **NEVER** hardcode repo-specific contract symbols verbatim into main `SKILL.md` (Step 5 must keep main `SKILL.md` portable with workspace-probing steps and invariants).

## De-pollution & Recoverability
- **Recoverable Input**: `<exact self-contained input snippet or minimal fixture sketch>`
- **Task Specifics To Mask**:
  - Entity names -> `<PLACEHOLDER>`
  - Specific file paths -> `<PATH_PLACEHOLDER>`
```

Write `<work>/stages.md` summarizing all stage slugs, their pre-$t^*$ observable entry states, and whether a relevant skill was already opened in the read log before $t^*$.
