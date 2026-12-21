---
name: skill-evolve-draft-evolve
description: Author new skills or perform targeted single-part evolution conditioned on the student profile and deterministic attribution decisions, enforcing prefix-grounded triggers, action-first anti-paralysis rules, and bidirectional recall+adherence test cases.
---

# Draft & Evolve Skill

Read `<work>/decision.md`, `<work>/evidence/<slug>.md`, `<work>/student-profile.md`, and the current content of any target skill.

Produce or update skill candidates in `<work>/<slug>/v{k}/SKILL.md` along with test cases in `<work>/<slug>/cases.md`. When creating multiple small draft or fixture files, batch them in parallel tool calls or a single shell command.

## 1. Golden Rules for Drafting & Evolving

1. **Condition on Student Profile**: Read `<work>/student-profile.md` FIRST. Ensure triggers are recognizable and steps are executable by this model.
2. **Pushy Imperative Intent-First Triggers & Session-Language Alignment (Anti-Undertrigger & Anti-Quote-Overfit)**:
   - Frontmatter `name` and `description` MUST each be a single line (PilotDeck ignores multi-line YAML — **NEVER** use YAML block scalars like `>-`, `>`, `|-`, or `|`, and never wrap `description:` onto indented continuation lines; stay comfortably under 1024 characters / ~100–200 words).
   - **Session-Language Alignment**: Write **BOTH frontmatter `description:` AND the body** in the **same primary language as the user's original sessions** (keeping standard technical terms and code identifiers naturally as used in those sessions; **NEVER** write an English-only `description:` while putting the session's primary language only inside the body, and never copy literal user quotes).
   - **Pushy Imperative Intent-First Framing**: Models naturally **undertrigger** skills when `description` reads like a passive tool summary. Write `description` in a **pushy imperative** (`Make sure to use this skill whenever... even if the user doesn't explicitly name it...` / `每当用户涉及……时务必使用此技能，即使用户只是以提问或提议方式间接提及……`), followed by a narrow negative exclusion (`Do not use for...`). Focus on **what the user is trying to achieve (intent)** rather than internal implementation class names. **NEVER** use passive tool-intro framing (`使用 X 进行 Y`, `This skill does...`, `Perform gap analysis...`).
   - **All "When to Use" Goes in `description`**: Because catalog routing sees ONLY `(name, description)`, put **every** core trigger intent directly inside the single-line `description` — never rely on `## When to use` in the body to rescue undertriggering.
   - **NEVER** put post-hoc root causes, outcomes from after $t^*$, or abstract architectural jargon invisible at task entry into `description` or `When to use`.
3. **Portable Main `SKILL.md` + `references/` Protocol & Pattern Separation**:
   - Strip all private/session-specific literals (repo/file names, project IDs, commit hashes, hardcoded thresholds, answer fragments) AND **NEVER** hardcode repo-specific RPC/protocol symbol names or literal payload keys into main `SKILL.md` — hardcoding contract symbols in main `SKILL.md` breaks transferability and tempts the student to edit or call symbols that do not exist in another workspace.
   - **PRESERVE** standard technical domain concepts, state/ordering invariants, and backward-compatibility principles.
   - **External Host/Platform Protocol References & Branching Patterns in `references/`**: When the failure involves non-trivial branching/fallback/state-ordering logic OR an external host/platform protocol that is not defined inside a standalone plugin workspace, place a dedicated reference code/contract file under `<work>/<slug>/v{k}/references/` and link it by relative path from main `SKILL.md` (instructing the executor to consult `references/` only when matching that protocol family and never to edit non-existent local files). For purely self-contained generic control flow, a concise 3–6 line abstract pattern snippet in `SKILL.md` is also acceptable.
4. **Environment-First Grounding (Workspace-Relative Probe Before Act)**:
   - Every operational skill's opening step MUST instruct the executor to **probe the live current workspace `.` first** (inspect actual local files, interfaces, configs, and test commands via `ls` / `rg --files`) and bind the skill's invariants to the exact method names and payload shapes that actually exist locally before making edits.
   - **NEVER** hardcode historical multi-repo paths (e.g., `crates/<repo>/src/...`, `packages/<pkg>/src/...`), machine absolute paths (`/Users/...`, `/private/tmp/...`), or specific commit hashes (`d141e1dd`) inside `Steps` commands — the target workspace may be a standalone single-package repo where sibling directories do not exist.
   - Never assume or fabricate unverified interfaces, flags, or parameters; verify changes against the environment's **existing** checks/tests without rewriting pre-existing checks to fit invented behavior.
5. **Four-Part Step Contract & Step Budget**:
   - Restrict `Steps` to 3–7 high-signal steps (typically 150–350 words total body).
   - Every operational step follows: **"When `<observable condition>`, do `<action>`; verify `<signal>`; if it fails, `<fallback>`."**
6. **Action-First Anti-Paralysis & Mandatory Final Edit-and-Verify Step**:
   - **NEVER** write a rule that tells the agent to stop at zero edits merely because an external layer, host repo, or sibling service is absent from the current workspace.
   - **NEVER** turn a code/config/behavior-change stage into a read-only "Diagnose and explain / Gap analysis / Present findings" skill.
   - **Mandatory Final Step**: Every operational skill's final step in `## Steps` MUST explicitly instruct the executor to: (a) **edit the local implementation file(s) discovered in Step 1** using only verified existing local interfaces — **including when the user frames a concrete change as a question + proposal** (never stopping at an analysis-only reply), (b) **run the workspace's existing local tests/checks** and confirm they pass without tampering with pre-existing tests, and (c) record any truly external-layer follow-up only after local edits and tests are green.
7. **Evolving Issue Tracker (EIT) & Bounded Patch Budget**:
   - Maintain a lightweight `<work>/<slug>/issues.md` recording `(issue_id, failure_pattern, status, prior_attempts_and_outcomes)` across revisions so known issues are refined rather than overwritten or oscillating.
   - When evolving an existing skill (`REVISE_TRIGGER` / `REVISE_BODY`), apply **bounded minimal logical hunks (1–3 hunks)** rather than full-file rewrites; if the previous revision caused regression or volatility, tighten the edit budget to **1 focused hunk**.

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
- **Update `<work>/<slug>/issues.md` (EIT)** with the observed failure pattern and prior attempt outcome before editing.
- **Apply Bounded Patch (1–3 logical hunks; 1 hunk if volatile)** to `Steps` and/or `Do not use when`:
  - Focus on the step where $t^*$ occurred; add/strengthen environment probing where the agent guessed unverified interfaces; remove paralyzing stop-without-editing clauses; compress instead of appending.

### Action D: `MERGE_DEDUP`
Copy the target skill to `<work>/<slug>/v1/SKILL.md`, inline the new rule/edge-case cleanly without duplicating existing steps, and keep `description` bounded.

---

## 3. Generate Bidirectional Test Cases (`<work>/<slug>/cases.md`)

For every drafted or evolved skill, write `<work>/<slug>/cases.md` with **two mandatory sections**:

### A. Catalog Routing Cases (for Phase A Recall & Precision)
Entry-state prompts/observations ONLY — in the original session's primary language, de-polluted, NO skill name or rule hints:
- **Positive Recall (`pos-1`, `pos-2`, optionally `pos-3`)**: Substantive, multi-step or specialized requests (not trivial 1-step file reads) covering varied phrasings of the same intent — including casual, implicit, and question-proposal phrasings where the user does NOT name the skill but clearly needs `<slug>`.
- **Negative Exclusion (`neg-1`, `neg-2`, optionally `neg-3`)**: Tricky **near-miss** requests that share domain keywords/concepts with `<slug>` but actually require a different subsystem or tool (matching `Do not use when`), where the agent MUST NOT open `<slug>` — never use obviously irrelevant toy negatives.

### B. Sandbox Execution Cases (for Phase B Natural-First Adherence)
Exactly **1** high-signal reproducible case (`exec-1`) per candidate:
- **Fixture Size Cap**: Keep the disposable workspace fixture strictly minimal — **at most 3 small files, ≤100 total lines of code, and a `<1s` local test** under `<work>/sandbox/<slug>/exec-1/` (never write large fixture-generator scripts). Include **real, inspectable existing boundaries/interfaces** the agent must discover by probing the workspace (do not spell them out in the prompt).
- **Frozen Evaluation & Coverage**: Include both the primary fix check and at least one **boundary / adversarial / regression** check that already passes pre-fix and must remain green. Attach concise `failure_feedback` to each check stating what actionable evidence the optimizer should learn if it fails. Never shrink cases or weaken checks after a failure.
- **Request**: Realistic, anti-spoilered user prompt (do NOT name the skill or spell out the hidden defect/rule).
- **Acceptance Criteria**:
  1. Natural skill opening observed in tool trace (`read_skill` / `SKILL.md` read).
  2. Environment probe observed before editing (agent inspects existing workspace files/interfaces rather than guessing).
  3. **Frozen Oracle Integrity**: Pre-existing test/oracle files remain unmodified (and pass after restoring the frozen snapshot), flipping primary checks from FAIL (pre-fix) to PASS (post-fix) with zero regressions on protected checks and non-zero local edits.
  4. Zero leakage of session-specific literals.
