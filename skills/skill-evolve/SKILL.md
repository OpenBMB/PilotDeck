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

## Selection rules

When the user does not specify sessions, use the current project and the highest-scoring eligible sessions, up to 10. When the user does not specify subtasks, include all eligible subtasks from the selected sessions. When the user says “all”, remove the default count but keep the current-project boundary unless they also request all projects. Keep at most five task types.

When prior feedback exists, add it to the session score: repeated successful reuse is positive evidence, repeated user correction is negative evidence, and no usage is unknown rather than failure. Never treat one successful run as proof of generalization.

Never use a request involving sending messages, pushing code, deleting files, publishing, or other external side effects as a test case. Such requests may inform a draft but must be marked as excluded in `subtasks.md`.

## Modes

In `auto` mode, use a separate planner/general-purpose subagent as the LLM-as-User role. It may choose the default scope, group task types, generate drafts, and run tests without asking at each stage. It must stop for missing information and before any existing skill is modified or installed. The planner must record its assumptions in `scope.md`; it must not invent transcript inputs or user preferences.

In `interactive` mode, ask the user to confirm `scope.md`, then `skill-plan.md`, then the final installation plan. Use natural language questions, but record the answer in the relevant artifact before proceeding.

## Boundaries

The matcher must classify each result as `new`, `merge`, `override`, or `unrelated` and list allowed files and sections. Do not edit an unrelated skill. Built-in skills are read-only; an override is installed at user level with the same name. Before a merge, copy the existing `SKILL.md` to `<work>/backup/<slug>/SKILL.md`.

The installer owns file writes and validates that the installed body is byte-for-byte the evaluated body. Curation is a proposal stage: it cannot silently merge or delete skills. Every merge must have representative regression cases and pass them before installation. If a user correction arrives after evaluation, create a new draft version and rerun its cases before installation.

## Completion

Write `install-report.md` with the paths written, backups made, test pass rates, mode, and next activation message. Leave all intermediate artifacts in the run directory so a later agent can resume from `run.md`.
