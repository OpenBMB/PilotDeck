---
name: skill-evolve-attribute-decision
description: Compare stage evidence against the existing skill library, deduplicate redundant capabilities, and route each failure deterministically via read logs to NEW, REVISE_TRIGGER, REVISE_BODY, MERGE, or DEPRECATE.
---

# Attribute Decision

Read `<work>/evidence/*.md`, `<work>/stages.md`, and the existing skills listed in `<available-skills>` (inspecting names and `description`/`When to use` fields).

Decide the exact evolution action for each stage.

## 1. Skill Library Matching & Overlap Check

For each candidate stage, compare its `Observable Entry State` and `Goal` against all existing skills in `<available-skills>`:
- **No Match**: No existing skill covers this entry state or problem domain.
- **Direct Match**: An existing skill already targets this exact entry state (e.g., `git-conflict-resolution`).
- **Partial Overlap / Variant**: An existing skill covers a broader or closely related topic, but lacks this specific subcase or user preference.

## 2. Deterministic Attribution Routing (Read-Log Based)

For stages requiring evolution, determine the action via deterministic routing:

| Situation | Read Log before $t^*$ | Decision Action | Target | Rationale |
| :--- | :--- | :---: | :--- | :--- |
| **No Existing Skill** | N/A | **`NEW`** | New `<slug>` | The capability is absent in the library. |
| **Skill Exists, Not Opened** | Skill $k \notin \text{ReadLog}$ | **`REVISE_TRIGGER`** | Existing `$k$` | Context mismatch: description failed to trigger when relevant. **Freeze body, rewrite `When to use`.** |
| **Skill Exists, Opened but Failed** | Skill $k \in \text{ReadLog}$ | **`REVISE_BODY`** | Existing `$k$` | Model mismatch: skill was followed but failed or lacked steps. **Freeze trigger, rewrite `Steps`.** |
| **Duplicate / Minor Variation** | Overlaps heavily with existing $k$ | **`MERGE_DEDUP`** | Existing `$k$` | Anti-bloat: merge rules into existing skill rather than adding redundant files. |
| **Persistent Repeat Failure** | Opened in 2+ consecutive runs and still failed | **`DEPRECATE`** | Existing `$k$` | The skill's strategy is fundamentally flawed or unsuitable for this model; discard or revert. |
| **Stage Solved without Issues** | Fully satisfied, no corrections | **`KEEP`** | - | No action needed. |

## 3. General (Non-Stage) Issues

If the evidence `Scope` was marked `general` (e.g., formatting rules, benchmark-specific delimiters):
- Route action as **`UPDATE_GLOBAL_CONVENTIONS`**.
- Do not create a single-use micro-skill. Record the rule to `<work>/global-conventions.md`.

## 4. Output Artifact

Write `<work>/decision.md`:

```markdown
# Evolution Decisions

| Stage Slug | Existing Match | Read Log Status | Action | Evolution Target | Focus |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `poetry-env-fix` | `python-venv` | Not opened before $t^*$ | `REVISE_TRIGGER` | `python-venv` | Clarify poetry lockfile trigger |
| `docker-mount-perm`| None | None | `NEW` | `docker-mount-perm` | Write full stage skill |
| `git-squash` | `git-helpers` | Opened at Step 2, failed | `REVISE_BODY` | `git-helpers` | Decompose rebase interactive steps |
| `format-clean` | `code-format` | Opened, user satisfied | `KEEP` | - | No modification |

## Action Summary
- NEW: 1
- REVISE_TRIGGER: 1
- REVISE_BODY: 1
- MERGE_DEDUP: 0
- DEPRECATE: 0
```
