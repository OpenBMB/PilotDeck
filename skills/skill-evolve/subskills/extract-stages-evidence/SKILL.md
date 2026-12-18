---
name: skill-evolve-extract-stages-evidence
description: Partition selected session transcripts into capability-coherent mid-task stages, diagnose failure causes, locate decisive failing step t*, and package positive/negative trajectories into evidence cards.
---

# Extract Stages & Evidence

Read `<work>/segments.md` (produced after 100% full-chunk reading of all selected sessions). Verify every selected session shows `N/N` chunks read (`Complete? = YES`); if any session is incomplete, finish reading its remaining chunks via `segment-sessions` first. When you need exact tool arguments or raw outputs around a candidate failing turn $t^*$, zoom into that narrow slice via `node "$SESSIONS" read <sessionId> --source auto --turns <start>-<end> --tool-chars 1200`. **Never** write custom Python/Node transcript-parsing scripts.

Across **all segments from all sessions** (especially middle and late segments where user corrections and implementation defects occur), extract recurring domain-mechanism subtasks, diagnose failures, and package structured evidence.

**Diagnosis Isolation Rule**: Do NOT read `student-profile.md` during this step so each round's diagnosis stays independent of prior profiles.

## 1. Stage Segmentation (Domain-Mechanism Stage Anchoring)

Do not anchor skills only at the whole-task level (whole-task descriptions only match task start and miss mid-task issues). Organize around **recurring domain-mechanism mid-task stages**:

- **Abstraction Floor (Domain-Mechanism vs. Generic Hygiene)**:
  - Every `stage` MUST anchor on a **concrete, recurring technical mechanism, data/state transformation, or operational workflow** (carrying standard domain terminology and observable structural cues).
  - **NEVER** over-abstract a technical failure into generic coding hygiene or meta-discipline (e.g., "how to edit large files", "how to read interfaces", "how to debug layers") — those lack concrete entry cues, fail natural catalog recall, and belong in `student-profile.md` or `global-conventions.md` (`scope: general`), NOT as standalone skills.
- **De-Pollution ≠ De-Domain**: Strip private/session literals (repo names, absolute paths, commit hashes, project IDs, ticket numbers), but **PRESERVE** standard technical domain terms, data shapes, and mechanism invariants so catalog triggers remain recognizable.
- **Observable Entry State**: Define each stage strictly by what the agent sees BEFORE the failing step $t^*$ (e.g., visible code/data/API shapes, config surfaces, CLI errors, or concrete user request verbs). Never use time markers ("at task start"), private project names, or post-hoc root causes.
- **Goal**: General technical aim of this sub-procedure without private literals.
- **Coverage**: Partition the session pool into at most $K=5$ capability-coherent stages.

## 2. Failure Diagnosis & Failing Step ($t^*$)

For every stage with a user correction or task failure:
1. Identify the **failure reason** visible in the trajectory.
2. Locate the **decisive failing step $t^*$**: the earliest step after which success was no longer reachable without undoing prior actions.
3. Record the **prefix steps strictly before $t^*$** (from stage start to $t^*-1$) separately from post-hoc diagnosis — trigger authors may ONLY use pre-$t^*$ observable cues.
4. Classify **Scope**:
   - `stage`: The error belongs to a recurring subtask stage.
   - `general`: The error belongs to global formatting/reporting conventions. General issues update `<work>/global-conventions.md`, not a specific skill.
5. Note any demonstrated **student weakness** (for Step 3 `profile-student`).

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

## De-pollution & Recoverability
- **Recoverable Input**: `<exact self-contained input snippet or minimal fixture sketch>`
- **Task Specifics To Mask**:
  - Entity names -> `<PLACEHOLDER>`
  - Specific file paths -> `<PATH_PLACEHOLDER>`
```

Write `<work>/stages.md` summarizing all stage slugs, their pre-$t^*$ observable entry states, and whether a relevant skill was already opened in the read log before $t^*$.
