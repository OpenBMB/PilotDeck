---
name: skill-evolve-draft-evolve
description: Author new skills or perform targeted single-part evolution conditioned on the student profile and deterministic attribution decisions, enforcing prefix-grounded triggers, action-first anti-paralysis rules, and bidirectional recall+adherence test cases.
---

# Draft & Evolve Skill

Read `<work>/decision.md`, `<work>/evidence/<slug>.md`, `<work>/student-profile.md`, and the current content of any target skill.

Produce or update skill candidates in `<work>/<slug>/v{k}/SKILL.md` along with test cases in `<work>/<slug>/cases.md`. When creating multiple small draft or fixture files, batch them in parallel tool calls or a single shell command.

## 1. Golden Rules for Drafting & Evolving

1. **Condition on Student Profile**: Read `<work>/student-profile.md` FIRST. Ensure triggers are recognizable and steps are executable by this model.
2. **Prefix-Grounded Observable Triggers (Anti-Hindsight)**:
   - Frontmatter `name` and `description` MUST each be a single line (PilotDeck ignores multi-line YAML).
   - `description` MUST name **concrete entry-state signals visible BEFORE step $t^*$** (e.g., code/interface shapes, config/CLI patterns, concrete error symptoms, or concrete user request verbs) followed by a narrow negative exclusion (`Do not use for...`).
   - **NEVER** put post-hoc root causes, outcomes from after $t^*$, or abstract architectural jargon invisible at task entry into `description` or `When to use`.
3. **De-Pollution & Generalization**:
   - Strip all session-specific strings, repo/file names, project IDs, commit hashes, thresholds, or answer fragments.
   - Replace specifics with generic placeholders (`<REPO_ROOT>`, `<CONFIG_FILE>`, `<ENTRY_FN>`).
4. **Four-Part Step Contract & Step Budget**:
   - Restrict `Steps` to 3–7 high-signal steps (typically 150–350 words total body).
   - Every operational step follows: **"When `<observable condition>`, do `<action>`; verify `<signal>`; if it fails, `<fallback>`."**
5. **Action-First Anti-Paralysis Rule**:
   - **NEVER** write a rule that tells the agent to stop at zero edits merely because an external layer, host repo, or sibling service is absent from the current workspace.
   - When local editable code and local tests exist for an actionable request, always instruct the agent to implement the smallest viable local change, run local verification, and record external-layer boundaries as a follow-up note.

---

## 2. Execution by Action Type

### Action A: `NEW`
Write `<work>/<slug>/v1/SKILL.md` with single-line `name` + `description`, `## When to use`, `## Steps` (3–7 four-part steps), `## Do not use when`, and `## Minimum verification`.

### Action B: `REVISE_TRIGGER` (Trigger Evolution Only)
The skill was needed but **not opened before $t^*$**:
- **FREEZE THE BODY**: Do NOT alter `Steps` or `Do not use when`.
- **Rewrite `description` and `When to use`**:
  - Ground ONLY in `Prefix Steps Before t*` and `Observable Entry State` from `<work>/evidence/<slug>.md` (use post-hoc diagnosis only to understand why it was missed, never as trigger wording).
  - Check surrounding descriptions in `<available-skills>` to keep the catalog line distinguishable.

### Action C: `REVISE_BODY` (Body / Content Evolution Only)
The skill was **opened before $t^*$ but failed, regressed, or caused zero-edit paralysis**:
- **FREEZE THE TRIGGER**: Do NOT alter `description` or `When to use`.
- **Rewrite `Steps` and/or `Do not use when`**:
  - Focus on the step where $t^*$ occurred; decompose coarse steps; remove paralyzing stop-without-editing clauses; compress instead of appending.

### Action D: `MERGE_DEDUP`
Copy the target skill to `<work>/<slug>/v1/SKILL.md`, inline the new rule/edge-case cleanly without duplicating existing steps, and keep `description` bounded.

---

## 3. Generate Bidirectional Test Cases (`<work>/<slug>/cases.md`)

For every drafted or evolved skill, write `<work>/<slug>/cases.md` with **two mandatory sections**:

### A. Catalog Routing Cases (for Phase A Recall & Precision)
Entry-state prompts/observations ONLY — de-polluted, renamed entities, NO skill name or rule hints:
- **Positive Recall (`pos-1`, `pos-2`, optionally `pos-3`)**: Realistic requests or mid-task observations of this exact stage class where the agent MUST open `<slug>`.
- **Negative Exclusion (`neg-1`, `neg-2`, optionally `neg-3`)**: 1–2 ordinary unrelated coding/debugging/doc requests + 1 near-miss boundary request matching `Do not use when`, where the agent MUST NOT open `<slug>`.

### B. Sandbox Execution Cases (for Phase B Natural-First Adherence)
1–2 reproducible cases:
- **Case ID**: `exec-1` (and optionally `exec-2`).
- **Execution Mode**: For any coding, debugging, refactoring, or contract skill, specify a **minimal disposable workspace fixture** (1–3 small files + fast `<2s` local fail-before-fix test) under `<work>/sandbox/<slug>/<case-id>/`.
- **Request**: Realistic, anti-spoilered user prompt (do NOT name the skill or spell out the hidden defect/rule).
- **Acceptance Criteria**:
  1. Natural skill opening observed in tool trace (`read_skill` / `SKILL.md` read).
  2. Executable local test flips from FAIL (pre-fix) to PASS (post-fix) with non-zero local edits on actionable code tasks and zero regressions.
  3. Zero leakage of session-specific literals.
