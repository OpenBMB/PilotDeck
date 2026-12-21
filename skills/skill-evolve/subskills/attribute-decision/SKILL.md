---
name: skill-evolve-attribute-decision
description: Compare stage evidence against the existing skill library, deduplicate redundant capabilities, and route each failure deterministically via read logs to NEW, REVISE_TRIGGER, REVISE_BODY, MERGE_DEDUP, or DEPRECATE.
---

# Attribute Decision

Read `<work>/subtask-types.md`, `<work>/evidence/*.md`, `<work>/stages.md`, and the existing skills listed in `<available-skills>` (inspecting names and `description` / `When to use` fields).

Decide the exact evolution action for each `SubtaskType` (`type/NNN`). Enforce **structural orthogonality (one `SubtaskType` → at most ONE skill)** across the evolved library (do not impose an arbitrary skill count, but reject generic reporting/checklist fluff and **NEVER** split one `SubtaskType` or technical subsystem into multiple overlapping skills — consolidate same-subsystem concerns into ONE cohesive skill so catalog routing has zero dilution or sibling collision).

## 1. Skill Library Matching, Overlap Check & Anti-Over-Generalization Gate

For each candidate stage, compare its `Observable Entry State` and `Goal` against all existing skills in `<available-skills>`:
- **No Match**: No existing skill covers this entry state or problem domain.
- **Direct Match**: An existing skill already targets this entry state.
- **Partial Overlap / Variant**: An existing skill covers a closely related domain, but lacks this specific subcase or user preference.
- **Anti-Over-Generalization Gate**:
  - **NEVER** create a generic coding-hygiene skill whose slug/description lacks a concrete technical subsystem or domain mechanism (e.g., `env-probe`, `code-navigate`, `contract-check`, `surgical-edit`).
  - **NEVER** `MERGE_DEDUP` a domain-mechanism failure cluster into a broad general coding-style skill (e.g., `karpathy-guidelines`) — broad style skills do not trigger reliably on concrete domain entry states. Keep domain-mechanism skills anchored in their own concrete domain terms, and fold pure coding hygiene into existing steps or `global-conventions.md`.
  - **Strong Orthogonality Rule**: Every resulting skill MUST target a distinct subsystem or workflow with non-overlapping catalog triggers (no arbitrary count cap, but zero subsystem overlap). If two candidate stages touch the same technical subsystem, **consolidate them into one cohesive skill** rather than emitting competing catalog entries.

## 2. Deterministic Attribution Routing (Read-Log Based)

For stages requiring evolution, determine the action deterministically from the read log strictly before $t^*$:

| Situation | Read Log before $t^*$ | Decision Action | Target | Rationale |
| :--- | :--- | :---: | :--- | :--- |
| **No Existing Skill** | N/A | **`NEW`** | New `<slug>` | The capability is absent in the library. |
| **Skill Exists, Not Opened** | $k \notin \text{ReadLog}(t^*)$ | **`REVISE_TRIGGER`** | Existing `$k$` | Context mismatch: description failed to trigger at entry. **Freeze body, rewrite `description` / `When to use`.** |
| **Skill Exists, Opened but Failed** | $k \in \text{ReadLog}(t^*)$ | **`REVISE_BODY`** | Existing `$k$` | Model mismatch: skill was opened but failed or caused zero-edit paralysis. **Freeze trigger, rewrite `Steps` / `Do not use when`.** |
| **Duplicate / Minor Variation** | Overlaps heavily with existing $k$ | **`MERGE_DEDUP`** | Existing `$k$` | Anti-bloat: merge rules into existing skill rather than adding redundant files. |
| **Persistent Repeat Failure** | Opened in 2+ consecutive runs and still failed or caused paralysis | **`DEPRECATE`** | Existing `$k$` | Strategy is harmful or unsuitable for this model; remove or replace. |
| **Stage Solved without Issues** | Fully satisfied, no corrections | **`KEEP`** | - | No action needed. |

## 3. General (Non-Stage) Issues

If the evidence `Scope` was marked `general` (e.g., formatting rules, reporting style):
- Route action as **`UPDATE_GLOBAL_CONVENTIONS`** and record to `<work>/global-conventions.md` instead of creating a generic micro-skill.

## 4. Output Artifact

Write `<work>/decision.md` with a summary table (`Stage Slug`, `Existing Match`, `Read Log Status`, `Action`, `Evolution Target`, `Allowed Scope`, `Focus`) and `Action Summary` counts. `Allowed Scope` must be a comma-separated list of plain heading paths (without `#` markers) that the install step may pass to `verify-install.mjs`; use `frontmatter` for description-only changes, `preamble` for pre-heading changes, and exact section paths such as `Steps` or `Protocol > Fallbacks` for body changes. For `NEW`, write `none`.
