---
name: skill-evolve-extract-stages-evidence
description: Partition selected session transcripts into capability-coherent mid-task stages, diagnose failure causes, locate decisive failing step t*, and package positive/negative trajectories into evidence cards.
---

# Extract Stages & Evidence

Read the selected session transcripts from `<work>/candidates.md`. Extract recurring subtasks, partition them into capability-coherent stages anchored by observable entry states, diagnose failures, and package structured evidence.

## 1. Stage Segmentation (Stage-Level Anchoring)

Do not anchor skills only at the whole-task level (whole-task descriptions only match task start and miss mid-task issues). Organise around **recurring mid-task stages**:

- **Observable Entry State**: Define each stage by what the agent sees when the stage begins (e.g., "Empty grep result", "Missing dependency error", "Unmerged git branch"). Do not use time markers ("at task start") or task-specific project names.
- **Goal**: General aim of this sub-procedure without task-specific literals.
- **Coverage**: Partition each trajectory into at most $K=5$ contiguous segments.

## 2. Failure Diagnosis & Failing Step ($t^*$)

For every stage with a user correction or task failure:
1. Identify the **failure reason** visible in the trajectory.
2. Locate the **decisive failing step $t^*$**: the earliest step after which success was no longer reachable without undoing prior actions.
3. Classify **Scope**:
   - `stage`: The error belongs to a recurring subtask stage (e.g., bad grep command, misconfigured port, unhandled error code).
   - `general`: The error belongs to global benchmark habits or formatting conventions (e.g., missing final response token, verbose Markdown wrapping, giving up early). General issues update the global conventions note, not a specific skill.
4. Note any demonstrated **student weakness** (e.g., failed to check exit code, assumed non-existent CLI flags, missed regex escape).

## 3. Evidence Packaging

For each identified stage, produce an evidence file `<work>/evidence/<slug>.md`:

```markdown
# Evidence: <slug>

## Stage Overview
- **Name**: <verb-noun-slug>
- **Goal**: <general capability goal>
- **Observable Entry State**: <what the agent observes when this situation begins>
- **Scope**: `stage` (or `general`)

## Causal Diagnostics
- **Source Session**: `<sessionId>` (Turn `<turnNumber>`)
- **Failing Step $t^*$**: Step `<N>` - `<bad action taken>`
- **Observed Failure Reason**: `<concrete observed cause>`
- **Read Log before $t^*$**:
  - Were any skills opened before $t^*$? `None` / `Opened: [<skill_name>] at step <M>`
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
- **Recoverable Input**: `<exact self-contained input snippet or file snippet>`
- **Task Specifics To Mask**:
  - Entity names -> `<PLACEHOLDER>`
  - Specific file paths -> `<PATH_PLACEHOLDER>`
```

Write `<work>/stages.md` summarizing all stage slugs, their entry states, and whether a relevant skill was already opened in the read log.
