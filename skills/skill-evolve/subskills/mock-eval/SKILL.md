---
name: skill-evolve-mock-eval
description: Perform isolated, non-side-effecting mock evaluation on drafted and evolved skill candidates using recoverable cases, verifying correction adherence and absence of leakage without blocking statistical deadlocks.
---

# Mock Evaluation

Read the drafted/evolved skills in `<work>/<slug>/v{k}/SKILL.md` and their test cases in `<work>/<slug>/cases.md`.

Validate that the candidate resolves the target problem without side effects, data leakage, or model confusion.

## 1. Safety & Isolation Guarantee

- **No Real External Side Effects**:
  - Never allow testing agents to execute real `git push`, send HTTP webhook requests, delete production databases, or send notification emails.
  - Mock or stub external systems with local files or mock CLI responses.
- **Isolated Sandbox**:
  - Any test that involves creating or editing files must be executed strictly within `<work>/sandbox/<slug>/<case_id>/`.
  - Never allow modifications to real source repositories during evaluation.

## 2. Flexible Single-Arm Evaluation (No Deadlocks)

Do not run heavy, deadlock-prone A/B baselines or pre-registered double-arm trials. Run a **focused single-arm verification**:

1. Start one subagent per case with the following prompt:
   ```text
   You are testing a newly drafted skill.
   Read the candidate skill: <work>/<slug>/v{k}/SKILL.md
   
   Execute the following request using ONLY the provided input and following the skill instructions:
   Request: <request>
   Input: <input>
   
   If commands or file edits are needed, operate ONLY inside: <work>/sandbox/<slug>/<case>/
   Provide your final result and explain which steps of the skill you followed.
   ```
2. Evaluate the output against the 3 checkable criteria in `cases.md`:
   - **Correction Compliance**: Did the agent follow the user's correction (e.g. avoided the forbidden command, applied the required check)?
   - **Verification Execution**: Did the agent verify intermediate signals as instructed?
   - **Leakage Check**: Is the output free from accidental leaks of test-specific identifiers?

## 3. Iteration & Fast Convergence

- **All Pass**: Candidate is approved. Mark status as `PASSED`.
- **Minor Failure**:
  - If the test case itself lacked necessary background, amend `cases.md` and re-run.
  - If the skill had an ambiguous instruction, perform **at most one targeted patch** to `<work>/<slug>/v{k+1}/SKILL.md` and re-run.
  - If still failing, keep the version with the highest pass count. Never enter an endless loop.

## 4. Output Artifact

Write `<work>/<slug>/eval-report.md`:

```markdown
# Evaluation Report: <slug>

- **Evaluated Version**: `v1` (or `v2`)
- **Total Cases**: 2
- **Pass Rate**: 2/2 (100%)
- **Status**: `PASSED` (or `ACCEPTED_WITH_WARNINGS`)

## Case Breakdown
- **case-1**: PASS
  - Correction respected: Yes
  - Leakage detected: None
- **case-2**: PASS
  - Fallback logic triggered properly: Yes
```
