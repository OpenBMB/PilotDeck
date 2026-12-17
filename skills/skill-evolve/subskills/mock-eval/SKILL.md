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
2. **Batch Phase A**: Launch **one** lightweight subagent with ONLY that catalog and all `pos-*` and `neg-*` routing cases across all candidates in this run. Ask it to output, for each case, which skill slug(s) it would open (or `none`) and a one-line reason.
3. Score Phase A:
   - **Catalog Recall**: fraction of `pos-*` cases that selected `<slug>` (required: **100%**, e.g. 2/2 or 3/3).
   - **Catalog Precision / Negative Exclusion**: fraction of `neg-*` cases that did NOT select `<slug>` AND zero unintended sibling double-hits (required: **100%**).
4. **Deterministic Routing on Phase A Failure**:
   - If any `pos-*` missed (under-trigger): route **`REVISE_TRIGGER`** (freeze body, rewrite `description` / `When to use` with concrete pre-$t^*$ entry cues, write `v{k+1}/SKILL.md`, and re-run Phase A).
   - If any `neg-*` false-triggered or collided with a sibling (over-trigger): tighten `Do not use for...` or merge overlapping candidates, and re-run Phase A.
   - Do **not** proceed to Phase B until Phase A passes (for `REVISE_BODY` where trigger is frozen, run Phase A as a quick regression check).

---

## 3. Phase B: Natural-First Executable Sandbox (End-to-End Recall + Adherence + Gated Patch Acceptance)

Test end-to-end natural opening, environment-grounded adherence, and non-regression in an isolated sandbox with a **frozen evaluation oracle**.

1. Materialize the minimal `exec-1` fixture into `<work>/sandbox/<slug>/exec-1/` (**≤3 small files, ≤100 total lines, `<1s` local test** containing both a primary fail-before-fix check and protected regression/boundary checks; never write heavy fixture generators) and confirm **fail-before-fix** (pre-fix test exits non-zero).
2. **Freeze the Oracle**: Save a read-only backup (e.g., `<work>/sandbox/<slug>/<case_id>/.oracle-backup/`) or SHA256 digest of all pre-existing test/evaluation files before any rollout. Never shrink case count or weaken frozen checks if a candidate fails.
3. Install the candidate `v{k}/SKILL.md` (alongside any existing/sibling project skills) into `<work>/sandbox/<slug>/<case_id>/.pilotdeck/skills/`.
4. Launch a fresh **write-capable** subagent (never a read-only `explore` subagent) inside `<work>/sandbox/<slug>/<case_id>/` with ONLY the realistic user `Request` from `cases.md`. When evaluating multiple candidates, launch their Phase B subagents **in parallel** in one turn.
   - **CRITICAL**: Do **NOT** tell the subagent to read `<work>/<slug>/v{k}/SKILL.md` or name the skill slug in the prompt.
5. **Enforce Frozen Oracle Integrity & Paired Gate**:
   - Check whether the subagent modified any frozen test/oracle file. Restore the frozen test snapshot before running post-edit verification so test-tampering or fabricated interfaces are immediately exposed.
   - Verify in the trace whether the subagent **probed the sandbox environment** (read existing files/interfaces) before editing.
   - **Paired Same-Case Acceptance Gate**: For `NEW` skills, the verified pre-fix frozen oracle state is the baseline (no separate no-skill rollout needed). For `REVISE_BODY` / `REVISE_TRIGGER`, compare `v{k}` directly against `v{k-1}`'s recorded result on the exact same frozen sandbox. Accept the candidate patch ONLY when the target check passes/improves AND all protected regression checks stay green with zero oracle tampering. Otherwise reject the patch and keep the prior version.
6. Inspect the actual subagent trace, workspace diff, oracle integrity, and post-edit frozen test result:
   - **Branch 1 — Opened Naturally + Environment Probed + Frozen Oracle Intact & PASS + Non-zero local edit + Zero leakage**:
     - Both **End-to-End Recall = PASS** and **Adherence = PASS** -> mark **`PASSED`** (record resolved issues in `<work>/<slug>/issues.md`).
   - **Branch 2 — Opened Naturally + Frozen Test FAIL, Oracle Tampered, Missing Environment Probe, Regression, or Zero-Edit Paralysis**:
     - Recall passed, **Adherence = FAIL** -> append the concrete `failure_feedback` and rejected attempt to `<work>/<slug>/issues.md` (EIT), route deterministic **`REVISE_BODY`** (freeze trigger; apply a bounded 1–3 hunk patch, or 1 hunk if the previous revision regressed; write `v{k+1}/SKILL.md` and re-run Phase B on the same frozen sandbox).
   - **Branch 3 — NOT Opened in Sandbox (despite passing Phase A)**:
     - Exposes mid-task context mismatch -> **End-to-End Recall = FAIL** -> record in `<work>/<slug>/issues.md` and route deterministic **`REVISE_TRIGGER`** grounded ONLY in the sandbox trajectory prefix strictly before failing step $t^*$.
     - Optionally run one quick `forced-read` diagnostic probe on a fresh copy so you also know whether the body passes Adherence before finalizing `v{k+1}`.

Allow **at most 1 targeted revision** (`v1 -> v2`) per failing candidate. If `v1` already passes Phase A and Phase B, mark it **`PASSED`** immediately — do NOT spend budget polishing already-passing skills. Never enter an endless loop. If a candidate still fails Phase A Recall/Precision, fails Phase B Adherence / Frozen Oracle Integrity, or causes zero-edit paralysis after `v2`, mark status **`REJECTED`** — do NOT install it.

---

## 4. Output Artifact (`<work>/<slug>/eval-report.md`)

Write `<work>/<slug>/eval-report.md`:

```markdown
# Evaluation Report: <slug>

- **Evaluated Version**: `v1` (or `v2`)
- **Catalog Recall (Phase A)**: `2/2` (PASS/FAIL)
- **Catalog Precision / Neg Exclusion (Phase A)**: `2/2` (PASS/FAIL)
- **Sandbox Natural Open (Phase B)**: `yes` / `no`
- **Environment Probe Check (Phase B)**: `PASS` / `FAIL`
- **Frozen Oracle Integrity (Phase B)**: `INTACT` / `TAMPERED`
- **Executable Test (Phase B)**: `FAIL -> PASS` (pre-fix -> post-fix on restored frozen oracle)
- **Paired Gate Decision (Phase B)**: `ACCEPT` / `REJECT`
- **Adherence (Phase B)**: `PASS` / `FAIL`
- **Zero-Edit Paralysis Check**: `PASS` / `FAIL`
- **Leakage Check**: `PASS` / `FAIL`
- **EIT Issues Updated**: `<work>/<slug>/issues.md`
- **Revision Action Taken**: `NONE` | `REVISE_TRIGGER` | `REVISE_BODY`
- **Final Status**: `PASSED` | `REJECTED`

## Case Breakdown
- Phase A routing table (`pos-*`, `neg-*`, selected slug, verdict)
- Phase B sandbox diff, skill-open trace, pre-fix/post-fix test output
```
