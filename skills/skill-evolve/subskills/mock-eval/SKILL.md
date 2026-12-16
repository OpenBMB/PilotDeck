---
name: skill-evolve-mock-eval
description: Run two-phase cascading mock evaluation (Phase A catalog routing probe for recall/precision + Phase B natural-first isolated sandbox for end-to-end recall and adherence) with deterministic single-part revision.
---

# Mock Evaluation (Two-Phase Recall + Adherence)

Read `<work>/<slug>/v{k}/SKILL.md`, `<work>/<slug>/cases.md`, and `<work>/decision.md`.

Validate BOTH **Opening (Recall & Precision)** and **Following (Executable Adherence)** without statistical deadlocks.

## 1. Safety & Isolation Guarantee

- **No Real External Side Effects**: Never allow testing subagents to run `git push`, send network/webhook requests, or modify external repositories.
- **Isolated Sandbox**: All file edits and tests run strictly inside `<work>/sandbox/<slug>/<case_id>/`.

---

## 2. Phase A: Catalog Routing Probe (Recall + Precision)

Test whether the executing model naturally selects `<slug>` from a realistic catalog view **without seeing any skill body or path hint**.

1. Assemble a catalog list containing ONLY `(name, description)` lines for: the candidate `<slug>`, any already-installed project skills, sibling candidates from this run, and 2–3 ordinary unrelated skills.
2. Launch a lightweight subagent with ONLY that catalog and all `pos-*` and `neg-*` routing cases from `cases.md`. Ask it to output, for each case, which skill slug(s) it would open (or `none`) and a one-line reason.
3. Score Phase A:
   - **Catalog Recall**: fraction of `pos-*` cases that selected `<slug>` (required: **100%**, e.g. 2/2 or 3/3).
   - **Catalog Precision / Negative Exclusion**: fraction of `neg-*` cases that did NOT select `<slug>` AND zero unintended sibling double-hits (required: **100%**).
4. **Deterministic Routing on Phase A Failure**:
   - If any `pos-*` missed (under-trigger): route **`REVISE_TRIGGER`** (freeze body, rewrite `description` / `When to use` with concrete pre-$t^*$ entry cues, write `v{k+1}/SKILL.md`, and re-run Phase A).
   - If any `neg-*` false-triggered or collided with a sibling (over-trigger): tighten `Do not use for...` or merge overlapping candidates, and re-run Phase A.
   - Do **not** proceed to Phase B until Phase A passes (for `REVISE_BODY` where trigger is frozen, run Phase A as a quick regression check).

---

## 3. Phase B: Natural-First Executable Sandbox (End-to-End Recall + Adherence)

Test end-to-end natural opening and executable adherence in an isolated sandbox.

1. Materialize the minimal fixture into `<work>/sandbox/<slug>/<case_id>/` (1–3 small files + fast `<2s` local test) and confirm **fail-before-fix** (pre-fix test exits non-zero).
2. Install the candidate `v{k}/SKILL.md` (alongside any existing/sibling project skills) into `<work>/sandbox/<slug>/<case_id>/.pilotdeck/skills/`.
3. Launch a fresh subagent inside `<work>/sandbox/<slug>/<case_id>/` with ONLY the realistic user `Request` from `cases.md`.
   - **CRITICAL**: Do **NOT** tell the subagent to read `<work>/<slug>/v{k}/SKILL.md` or name the skill slug in the prompt.
4. Inspect the actual subagent trace, workspace diff, and post-edit test result:
   - **Branch 1 — Opened Naturally + Executable Test PASS + Non-zero local edit + Zero leakage**:
     - Both **End-to-End Recall = PASS** and **Adherence = PASS** -> mark **`PASSED`**.
   - **Branch 2 — Opened Naturally + Executable Test FAIL (or Zero-Edit Analysis Paralysis)**:
     - Recall passed, **Adherence = FAIL** -> deterministic **`REVISE_BODY`** (freeze trigger; revise `Steps` to fix the failure or remove stop-without-editing clauses; write `v{k+1}/SKILL.md` and re-run Phase B).
   - **Branch 3 — NOT Opened in Sandbox (despite passing Phase A)**:
     - Exposes mid-task context mismatch -> **End-to-End Recall = FAIL** -> deterministic **`REVISE_TRIGGER`** grounded ONLY in the sandbox trajectory prefix strictly before failing step $t^*$.
     - Optionally run one quick `forced-read` diagnostic probe on a fresh copy so you also know whether the body passes Adherence before finalizing `v{k+1}`.

Allow **at most 2 targeted revisions** (`v1 -> v2 -> v3`) per candidate. Never enter an endless loop. If a candidate still fails Phase A Recall/Precision, fails Phase B Adherence, or causes zero-edit paralysis, mark status **`REJECTED`** — do NOT install it.

---

## 4. Output Artifact (`<work>/<slug>/eval-report.md`)

Write `<work>/<slug>/eval-report.md`:

```markdown
# Evaluation Report: <slug>

- **Evaluated Version**: `v1` (or `v2` / `v3`)
- **Catalog Recall (Phase A)**: `2/2` (PASS/FAIL)
- **Catalog Precision / Neg Exclusion (Phase A)**: `2/2` (PASS/FAIL)
- **Sandbox Natural Open (Phase B)**: `yes` / `no`
- **Executable Test (Phase B)**: `FAIL -> PASS` (pre-fix -> post-fix)
- **Adherence (Phase B)**: `PASS` / `FAIL`
- **Zero-Edit Paralysis Check**: `PASS` / `FAIL`
- **Leakage Check**: `PASS` / `FAIL`
- **Revision Action Taken**: `NONE` | `REVISE_TRIGGER` | `REVISE_BODY`
- **Final Status**: `PASSED` | `REJECTED`

## Case Breakdown
- Phase A routing table (`pos-*`, `neg-*`, selected slug, verdict)
- Phase B sandbox diff, skill-open trace, pre-fix/post-fix test output
```
