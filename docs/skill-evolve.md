# Skill Evolve

PilotDeck's `skill-evolve` is an agentic workflow for turning selected conversations into reusable skills. The orchestrator and subskills exchange Markdown artifacts under `.pilotdeck/skill-evolve/<timestamp>/`; the transcript reader is the only required deterministic parser.

The default mode is `auto`. It scores eligible sessions, resolves a default scope, extracts subtasks, finds related skills, drafts and evaluates candidates, and stops before an existing skill is changed or a skill is installed. `interactive` mode confirms the scope and skill plan in natural language before continuing.

The artifact chain is:

```text
candidates.md -> scope.md -> subtasks.md -> evidence/*.md
             -> skill-plan.md -> decision.md
             -> draft/SKILL.md + cases.md -> behavior-eval.md
             -> evaluation.md -> curation.md -> install-report.md
             -> feedback-ledger.md
```

Each artifact has YAML frontmatter with `kind`, `version`, `status`, `next-action`, and `source`. This makes a run inspectable and resumable while leaving the reasoning in ordinary Markdown.

The session scorer uses corrections, repeated tasks, accepted results, retries, and transcript completeness as signals. It defaults to the current project's ten highest-scoring eligible sessions when the user does not specify a scope. It includes all eligible subtasks unless the user narrows the scope.

The matcher classifies each task type as `new`, `merge`, `override`, or `unrelated`, and records an exact allowed scope. Built-in skills are read-only and are overridden at user level. Merges back up the previous file and are rejected when the proposed diff escapes the allowed scope.

The workflow borrows ExpeDistillation's quality boundaries without importing its benchmark runtime. Successful evidence uses `distill`, corrective evidence uses `diagnose`, and evaluation separates absolute behavior checks from the decision about whether to keep, revise, delete, add, split, or replace a skill. Curation only proposes deduplication, conflict resolution, low-value removal, and grouping; every behavior-changing merge receives regression cases before installation.

`behavior-eval` performs paired real-request evaluation: a fresh agent answers once with no candidate skill and once with the candidate skill, using the same input, tools, model settings, and criteria. The result records baseline, with-skill, delta, skill selection/read/application facts, and confounders. It is evidence for a decision, not proof that the skill caused every outcome.

Written-only evaluation remains the default. For an explicitly authorized executable-artifact smoke test, both arms may build disposable local artifacts in separate run directories and receive the same browser verification. Neither may edit the user's application or perform external actions. Freeze criteria and the trial budget first; label forced skill reading separately from natural selection. A query-only example bypasses historical-session ranking, so it cannot validate that stage.

`feedback-ledger` is the persistent data-flywheel artifact. It appends one record per run and later reuse: source sessions, selection signals, task type, candidate version, whether the skill was selected/read/applied, baseline and with-skill outcomes, user corrections, confirmation, and reuse count. Future scoring reads this ledger; missing usage remains unknown.

## Offline Session Sources

`skills/skill-evolve/scripts/sessions.mjs` supports:

```bash
node skills/skill-evolve/scripts/sessions.mjs list \
  --source pilotdeck|codex|auto \
  --project <substring> \
  --exclude-session <id[,id]> \
  --query <text> \
  --limit <n>
```

The default source is `pilotdeck` for backward compatibility. `codex` reads local rollout JSONL under `~/.codex/sessions/`; `auto` combines both sources and exposes `source` in every list/read result. Truncated JSONL tails are ignored. Codex records are summarized from user/assistant messages and tool call/result blocks. Same-source duplicate session IDs are de-duplicated by latest modification time.

## Installation Verification

`skills/skill-evolve/scripts/verify-install.mjs` is an installation-time verifier. It checks byte equality between the evaluated and installed complete `SKILL.md`, frontmatter and preamble changes, Markdown heading-path additions/deletions/renames/edits against `allowedScope`, and duplicate heading paths. It does not enforce runtime write permissions.
