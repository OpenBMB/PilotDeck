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

## 2. Phase A: Catalog Routing Probe (Synthetic + Real-Entry Replay + Cross-Sibling Orthogonality)

Test whether the executing model naturally selects the right skill from a realistic catalog view **without seeing any skill body or path hint**. **No `N/A` exemptions**: EVERY skill touched by this run (`NEW`, `REVISE_TRIGGER`, `REVISE_BODY`, and `MERGE_DEDUP` targets) MUST be evaluated in Phase A and Phase B — never mark an updated/merged existing skill `N/A` and pass it unverified.

1. Assemble a catalog list containing ONLY `(name, description)` lines for: all candidate/modified skills in this run, any already-installed project skills, and 2–3 ordinary unrelated skills.
2. **Batch Phase A (Three Mandatory Tracks — Tool-Competing Trigger Probe)** — Launch a lightweight subagent with that catalog **and normal workspace/shell tools available** (so deciding to invoke `read_skill` competes realistically with acting directly, rather than a paper-only multiple-choice quiz) across ALL THREE tracks:
   - **Track 1 — Synthetic Recall & Precision (`pos-*`, `neg-*`)**: All substantive implicit-intent `pos-*` and tricky near-miss `neg-*` routing cases from each candidate's `cases.md`.
   - **Track 2 — Library-Level Real-Entry Replay (`real-1..N`)**: Extract the **de-polluted real pre-$t^*$ user entry requests** directly from `<work>/evidence/*.md` in the **original session's primary language** (one per actionable failure cluster — NEVER translate them into another language and NEVER author them from the drafted skill wording!). Ask the subagent which skill slug(s) from the full catalog it would open (or `none`) for each `real-*` prompt.
   - **Track 3 — Cross-Sibling Orthogonality Matrix**: Automatically treat every `pos-*` case of skill $A$ as a **negative exclusion test** for every sibling skill $B \neq A$, and verify that every `real-*` prompt in Track 2 routes to **exactly 1 primary skill** (zero ambiguous sibling double-hits).
3. Score Phase A:
   - **Synthetic Recall (`pos-*`)**: **100%** per candidate.
   - **Precision / Negative Exclusion (`neg-*`)**: **100%** per candidate.
   - **Real-Entry Replay Recall (`real-*`)**: Every actionable failure cluster from `evidence/*.md` MUST be naturally matched by its intended skill (0 unhit clusters).
   - **Cross-Sibling Orthogonality**: **0 sibling collisions** (no two skills hit on the same `pos-*` or `real-*` prompt).
4. **Deterministic Routing on Phase A Failure**:
   - If any `pos-*` OR `real-*` missed (under-trigger): route **`REVISE_TRIGGER`** (freeze body; generalize the missed queries into broader **user-intent categories** with pushy imperative phrasing in the session's primary language — **NEVER** overfit by appending a growing list of specific queries; try a distinct sentence structure if prior attempts failed, stay under 1024 chars, write `v{k+1}/SKILL.md`, and re-run Phase A).
   - If two sibling skills collide on the same `pos-*` or `real-*` prompt (orthogonality failure): route **`MERGE_DEDUP`** to consolidate same-subsystem siblings into one cohesive skill (or tighten `Do not use for...` only if they cover truly distinct subsystems), and re-run Phase A.
   - If any `neg-*` false-triggered (over-trigger): tighten `Do not use for...`, and re-run Phase A.
   - Do **not** proceed to Phase B until all three tracks of Phase A pass.

---

## 3. Phase B: Natural-First Executable Sandbox (End-to-End Recall + Adherence + Gated Patch Acceptance)

Test end-to-end natural opening, environment-grounded adherence, and non-regression in an isolated sandbox with a **frozen evaluation oracle**.

1. Materialize the minimal `exec-1` fixture into `<work>/sandbox/<slug>/exec-1/` (**≤3 small files, ≤100 total lines, `<1s` local test**) grounded in the **Mock-Eval Contract Fixtures** recorded in `<work>/evidence/<slug>.md` (concrete API/protocol contracts and regression boundaries live inside this sandbox fixture and its frozen oracle, NOT hardcoded in `SKILL.md`). Include both a primary fail-before-fix contract check (which fails if the student invents undocumented parameters or breaks phase ordering/payload branching) and protected backward-compatibility/regression checks; confirm **fail-before-fix** (pre-fix test exits non-zero).
2. **Freeze the Oracle**: Save a read-only backup (e.g., `<work>/sandbox/<slug>/<case_id>/.oracle-backup/`) or SHA256 digest of all pre-existing test/evaluation files before any rollout. Never shrink case count or weaken frozen checks if a candidate fails.
3. Install the candidate `v{k}/SKILL.md` (and any sibling `v{k}/references/` files, alongside existing/sibling project skills) into `<work>/sandbox/<slug>/<case_id>/.pilotdeck/skills/<slug>/`.
4. Launch a fresh **write-capable** subagent (never a read-only `explore` subagent) inside `<work>/sandbox/<slug>/<case_id>/` with ONLY the realistic user `Request` from `cases.md`. When evaluating multiple candidates, launch their Phase B subagents **in parallel** in one turn.
   - **CRITICAL**: Do **NOT** tell the subagent to read `<work>/<slug>/v{k}/SKILL.md` or name the skill slug in the prompt.
5. **Enforce Frozen Oracle Integrity & Paired Gate**:
   - Check whether the subagent modified any frozen test/oracle file. Restore the frozen test snapshot before running post-edit verification so test-tampering or fabricated interfaces are immediately exposed.
   - Verify in the trace whether the subagent **probed the sandbox environment** (read existing files/interfaces) before editing.
   - **Paired Same-Case Acceptance Gate**: For `NEW` skills, the verified pre-fix frozen oracle state is the baseline (no separate no-skill rollout needed). For `REVISE_BODY` / `REVISE_TRIGGER`, compare `v{k}` directly against `v{k-1}`'s recorded result on the exact same frozen sandbox. Accept the candidate patch ONLY when the target check passes/improves AND all protected regression checks stay green with zero oracle tampering. Otherwise reject the patch and keep the prior version.
6. Inspect the actual subagent trace, workspace diff, oracle integrity, and post-edit frozen test result:
   - **Branch 1 — Opened Naturally + Environment Probed + Frozen Oracle Intact & PASS + Non-zero local edit + Zero leakage**:
     - Both **End-to-End Recall = PASS** and **Adherence = PASS** -> mark **`PASSED`** (record resolved issues in `<work>/<slug>/issues.md`).
   - **Branch 2 — Opened Naturally + Frozen Test FAIL, Oracle Tampered, Missing Environment Probe, Regression, Explanation-Only Reply, or Zero-Edit Paralysis**:
     - Recall passed, **Adherence = FAIL** (any zero-edit or text-only explanation on an actionable code/config task fails immediately) -> append the concrete `failure_feedback` and rejected attempt to `<work>/<slug>/issues.md` (EIT), route deterministic **`REVISE_BODY`** (freeze trigger; apply a bounded 1–3 hunk patch, or 1 hunk if the previous revision regressed, replacing read-only explanation wording with concrete Probe → Edit → Verify steps; write `v{k+1}/SKILL.md` and re-run Phase B on the same frozen sandbox).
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
- **Catalog Recall (Phase A, Track 1 `pos-*`)**: `2/2` (PASS/FAIL)
- **Catalog Precision / Neg Exclusion (Phase A, Track 1 `neg-*`)**: `2/2` (PASS/FAIL)
- **Real-Entry Replay Recall (Phase A, Track 2 `real-*`)**: `N/N` (PASS/FAIL)
- **Cross-Sibling Orthogonality (Phase A, Track 3)**: `0 collisions` (PASS/FAIL)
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
