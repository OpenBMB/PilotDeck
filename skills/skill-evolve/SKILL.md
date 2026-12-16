---
name: skill-evolve
description: Turn selected PilotDeck conversations into tested reusable skills through an agentic Markdown workflow, with automatic or interactive scope selection and bounded skill updates.
---

# Skill Evolve

This skill orchestrates a recoverable skill-evolution run. Agents communicate through Markdown artifacts under `<project root>/.pilotdeck/skill-evolve/<timestamp>/`. Treat artifact frontmatter as the control protocol and the body as the human-readable record.

Use the language of the user's request. The default mode is `auto`; use `interactive` when the user asks to choose, review, or guide the process. A run may switch to interactive mode whenever an ambiguity or an existing-skill overwrite requires a decision.

```bash
SKILL_ROOT={{SKILL_ROOT_SHELL}}
SESSIONS="$SKILL_ROOT/scripts/sessions.mjs"
```

## Contract

Create `<work>/run.md` with:

```md
---
kind: evolution-run
version: 1
mode: auto
stage: score-sessions
status: running
---
```

Every stage writes one artifact with these fields in frontmatter:

- `kind`
- `version`
- `status`: `complete`, `needs-input`, `failed`, or `skipped`
- `next-action`
- `source`

Do not advance when the required artifact is missing, malformed, or has a non-complete status. On failure, write the cause and the smallest recovery action to the artifact.

## Evidence-bounded engineering

Skill candidates must improve ordinary engineering work, not replace technical
judgment with a topic-specific answer. Keep the shared evidence discipline here;
do not copy this whole section into every generated skill. Before drafting rules,
require an evidence
ledger with three labels:

- `observed`: directly supported by supplied source, tool output, test, or user
  statement; preserve identity, ordering, units, and failure behavior;
- `inferred`: a useful interpretation that is not yet a fact; state the assumption
  and the observation that would confirm or refute it;
- `unknown`: missing, truncated, unavailable, or unexecuted evidence; do not fill it
  with a plausible implementation detail.

Reconstruct the smallest relevant execution slice before proposing a change. Start at
the requested entry point, follow local callers and callees far enough to identify
the decision predicate, mutation boundary, returned value, and error or exit path,
then stop. Do not expand to neighboring modules or a package-wide redesign unless
the local slice shows the request cannot be expressed there. Separate current
behavior, proposed change, and verification plan. A successful dispatch, visible
registration, or author's claim is not runtime proof.

When an early construction point appears fixed, inspect the later request lifecycle,
projection, consumer, or serialization boundary before concluding that the behavior
is impossible or requires a new upstream contract. Prefer an existing later boundary
when it is actually reached for the requested operation. This is a search heuristic,
not permission to assume that a hook exists: mark the boundary as observed only after
tracing its caller and return contract.

For written engineering deliverables, answer the requested current-behavior question
first in the vocabulary of the supplied materials. Then give the smallest local
implementation direction and the next confirming check. Do not let a long list of
unknowns, optional redesigns, or future integration work obscure the direct answer.

Prefer the smallest reversible change. Verification must be executable when
possible and cover the normal path plus an appropriate boundary, failure,
cancellation, repeated-application, or unchanged-input case. If a dependency is
unavailable, use a deterministic injected substitute only to exercise the local
contract and label integration as unknown.

### Action-first drafting

When the request gives a concrete implementation direction and the workspace has
editable code plus local tests, implement the smallest viable change from the
observable local interfaces and run a focused test. Record inaccessible external
context as a limitation or follow-up; do not stop at zero edits merely because
some context is unknown. Ask for clarification only for a material ambiguity in
the goal or an irreversible external side effect. Use a fast edit-test loop:
inspect the smallest relevant slice, make an early scoped edit, and test before
expanding exploration or producing extra artifacts.

Do not encode source-specific names, paths, line numbers, thresholds, rubric terms,
answer fragments, or trigger phrases from a source task into a reusable skill.
Remove those details from drafts and cases; retain only the transferable procedure.
Changing unrequested behavior, speculating beyond the evidence, or turning an unknown
into a fact is a draft defect that requires revision.

## Stages

1. Run `subskills/score-sessions/SKILL.md`. It reads sessions with `sessions.mjs` and writes `candidates.md`.
2. Run `subskills/resolve-scope/SKILL.md`. It combines the user's request and `candidates.md`, then writes `scope.md`. In `interactive` mode, show the proposed scope and wait for the user's answer.
3. Run `subskills/extract-subtasks/SKILL.md`. It reads the selected sessions and writes `subtasks.md`.
4. Run `subskills/evidence/SKILL.md`. It packages task constraints, successful behavior, failed behavior, corrections, and unknowns into one evidence file per task type.
5. Run `subskills/match-skills/SKILL.md`. It compares the evidence with `<available-skills>` and writes `skill-plan.md`.
6. Run `subskills/attribution-decision/SKILL.md`. It classifies the gap as keep, revise, delete, add, split, replace, or insufficient-evidence and writes `decision.md`.
7. For every approved task type, run `subskills/draft-skill/SKILL.md`. Use `distill` for successful evidence and `diagnose` for corrective evidence. Write drafts and one to three real, non-side-effecting cases.
8. Run `subskills/behavior-eval/SKILL.md`. Run the same real request without the draft and with the draft, then write a paired baseline/with-skill report.
9. Run `subskills/evaluate-skill/SKILL.md`. Combine case acceptance with the paired behavior report, revise at most three versions, and write `evaluation.md`.
10. Run `subskills/curation/SKILL.md`. Check duplicates, conflicts, low-value candidates, merge proposals, and regression cases; write `curation.md`.
11. Run `subskills/install-skill/SKILL.md`. Show the plan and evaluation in `interactive` mode. Always require confirmation before replacing or merging an existing skill. Install only the exact version recorded as passed.
12. Run `subskills/feedback-ledger/SKILL.md`. Append the run's selection, usage, behavior delta, user confirmation, installation result, and later corrections to `feedback-ledger.md`.

For repeated comparisons, freeze the request, available tools, model settings, budget,
criteria, and artifact layout before the first arm. Use fresh sessions and pair each
treatment with a same-case baseline. A repeat is an independent execution, not a
retry selected after seeing a preferred result.

## Selection rules

When the user does not specify sessions, use the current project and the highest-scoring eligible sessions, up to 10. When the user does not specify subtasks, include all eligible subtasks from the selected sessions. When the user says “all”, remove the default count but keep the current-project boundary unless they also request all projects. A single evolution run may produce at most five high-leverage, non-overlapping task types or skills, and should prefer 1–3 sharp, high-precision skills over filling the cap with generic advice. Prefer skills that directly change implementation correctness or prevent a recurring engineering defect. Reject or merge generic meta-process, verification-checklist, evidence-ledger, or reporting-style skills unless they demonstrate measurable executable lift over baseline.

When prior feedback exists, add it to the session score: repeated successful reuse is positive evidence, repeated user correction is negative evidence, and no usage is unknown rather than failure. Never treat one successful run as proof of generalization.

Never use a request involving sending messages, pushing code, deleting files, publishing, or other external side effects as a test case. Such requests may inform a draft but must be marked as excluded in `subtasks.md`.

## Evaluation and reporting rules

When repeated arms are requested, run the requested number for every case and arm
unless an environment limit prevents it. Pre-register the aggregation rule: compute
the arithmetic mean from completed, scorable repetitions for each case and arm, but
mark the case or aggregate `UNKNOWN` when a required repetition is missing or
unscorable. Do not drop failures, substitute historical results, or use a successful
subset to manufacture a gain. Report each repetition before the mean, including
completion, score, UNKNOWN count, selected/read/applied trace facts, tokens, and cost;
write `UNKNOWN` rather than zero when a field is unavailable.

Call a result `improved` only when the frozen criteria show a higher treatment mean
under the pre-registered rule. If baseline is already at the maximum or all required
criteria pass, report `ceiling` or `no observed gain`; a tie is not evidence and
**must NOT be installed** (no lift, no install). Expose any per-case regression even
when another case improves. Natural selection is a separate adoption signal and cannot
repair a forced-read failure.

## Modes

In `auto` mode, use a separate planner/general-purpose subagent as the LLM-as-User role. It may choose the default scope, group task types, generate drafts, and run tests without asking at each stage. It must stop for missing information and before any existing skill is modified or installed. The planner must record its assumptions in `scope.md`; it must not invent transcript inputs or user preferences.

In `interactive` mode, ask the user to confirm `scope.md`, then `skill-plan.md`, then the final installation plan. Use natural language questions, but record the answer in the relevant artifact before proceeding.

## Boundaries

The matcher must classify each result as `new`, `merge`, `override`, or `unrelated` and list allowed files and sections. Each skill description must name a concrete technical action and scenario boundary. Avoid broad triggers such as generic verification, evidence, workflow, or implementation language. Do not edit an unrelated skill. Built-in skills are read-only; an override is installed at user level with the same name. Before a merge, copy the existing `SKILL.md` to `<work>/backup/<slug>/SKILL.md`.

The installer owns file writes and validates that the installed body is byte-for-byte the evaluated body. Curation is a proposal stage: it cannot silently merge or delete skills. It must compare trigger words and concrete scenario boundaries across all candidates, then merge or narrow candidates with overlapping triggers or repeated rules. Every merge must have representative regression cases and pass them before installation. If a user correction arrives after evaluation, create a new draft version and rerun its cases before installation.

## Completion

Write `install-report.md` with the paths written, backups made, test pass rates, mode, and next activation message. Leave all intermediate artifacts in the run directory so a later agent can resume from `run.md`.
