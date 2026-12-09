---
name: skill-evolve-draft-evolve
description: Author new skills or perform targeted evolution on existing skills conditioned on the student capability profile and deterministic attribution decisions, enforcing step-level verification contracts and de-pollution rules.
---

# Draft & Evolve Skill

Read `<work>/decision.md`, `<work>/evidence/<slug>.md`, `<work>/student-profile.md`, and the current content of target skills.

Produce or update skill candidates in `<work>/<slug>/v{k}/SKILL.md` along with test cases in `<work>/<slug>/cases.md`.

## 1. Golden Rules for Drafting & Evolving

1. **Condition on Student Profile**: Read `<work>/student-profile.md` FIRST. Ensure every step and check respects the student model's verified limits.
2. **De-Pollution & Generalization**:
   - Strip all session-specific strings, specific file names, project IDs, commit hashes, or private URLs.
   - Replace specifics with generic placeholders (e.g. `<REPO_ROOT>`, `<CONFIG_FILE>`, `<PORT>`).
   - Extract the transferable procedure, not the verbatim answer to a specific problem.
3. **Four-Part Step Contract**:
   Every operational step in `Steps` must follow the formula:
   > **"When `<observable condition>`, do `<action>`; verify `<signal>`; if it fails, `<fallback>`."**
4. **Step Budget**: Restrict skills to 3 to 7 high-signal steps. Avoid bloated monologues.

---

## 2. Execution by Action Type

### Action A: `NEW` (Drafting New Skill)
Write `<work>/<slug>/v1/SKILL.md`:
- **Frontmatter**: Single-line `name` and single-line `description` (PilotDeck ignores multi-line YAML frontmatter).
- **When to use**: State the **observable entry state** (what the agent sees in files, stdout, or env). Never use time markers ("at the start of a task") or arbitrary task names.
- **Steps**: 3-7 operational steps following the Four-Part Step Contract.
- **Do not use when**: Explicit negative triggers and boundary indicators.

### Action B: `REVISE_TRIGGER` (Trigger Evolution Only)
The skill was needed but **not opened before $t^*$**:
- **FREEZE THE BODY**: Do not alter `Steps` or `Do not use when`.
- **Rewrite `description` and `When to use`**:
  - Incorporate the exact observable symptoms and error signatures from `<work>/evidence/<slug>.md`.
  - **Surrounding Catalog Distinctness Check**: Read descriptions of neighboring skills in `<available-skills>`. Ensure the new description is cleanly distinguishable from existing skills and will not cause false-positive triggering.

### Action C: `REVISE_BODY` (Body / Content Evolution Only)
The skill was **opened before $t^*$, but the agent failed or required user correction**:
- **FREEZE THE TRIGGER**: Do not alter `description` or `When to use`.
- **Rewrite `Steps` and/or `Do not use when`**:
  - Focus specifically on the step where $t^*$ occurred.
  - Decompose failing actions into smaller, verifiable units.
  - Add explicit verification signals and fallback branches.
  - Incorporate user corrections as explicit operational rules with rationale.

### Action D: Both Trigger & Body Revised
If both aspects must be updated:
- Follow the **Body First, Trigger Second** ordering rule:
  1. Revise and solidify the body (`Steps`) first.
  2. Then write the trigger description (`When to use`) matching the solidified body.

### Action E: `MERGE_DEDUP` (Incremental Preference Merging)
- Copy the target skill to `<work>/<slug>/v1/SKILL.md`.
- Inline the new user preference or edge-case handling into the existing relevant step or as a new sub-clause.
- Keep the overall structure unified without creating a duplicate skill.

---

## 3. Generate Test Cases

For each drafted or evolved skill, write `<work>/<slug>/cases.md`:
- Extract 1 to 2 reproducible cases directly from the positive/negative trajectories in `evidence/<slug>.md`.
- Provide:
  - **Case ID**: `case-1`, `case-2`
  - **Request**: Verbatim user goal or prompt.
  - **Input**: Self-contained inline text or path to `<work>/<slug>/inputs/<case>.md`.
  - **Acceptance Criteria**:
    - Criterion 1: Directly validates that the previous user correction is respected.
    - Criterion 2: Confirms the four-part step contract is adhered to.
    - Criterion 3: Confirms zero leakage of specific session details.
