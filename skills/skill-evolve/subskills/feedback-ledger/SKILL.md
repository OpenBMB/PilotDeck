---
name: skill-evolve-feedback-ledger
description: Record reusable Skill selection, usage, paired behavior outcomes, confirmation, and later corrections for future session scoring.
---

# Feedback Ledger

Read `candidates.md`, `scope.md`, `skill-plan.md`, `decision.md`, every `behavior-eval.md`, `evaluation.md`, `curation.md`, and `install-report.md` when present. Append to `<project root>/.pilotdeck/skill-evolve/feedback-ledger.md`; create it with the same Markdown frontmatter contract if absent.

Append one record per task type and Skill version containing:

- `sessionId` and subtask ids;
- selection score and score signals;
- action and related Skill;
- candidate version and installed version, if any;
- selected/read/applied facts;
- baseline and with-skill criterion counts and delta;
- whether the result was inconclusive and why;
- `reuseCount`, `correctionCount`, `forcedReadPass`, `naturalSelectionPass`, `runner`;
- user confirmation, later correction, and timestamp;
- timestamp and next recommended action.

Use `unknown` when usage cannot be observed. Never turn missing usage into a failure. For future scoring, add positive weight for repeated successful reuse, negative weight for repeated user correction or regression, and no weight for a single unconfirmed result.

Deduplicate by `(sessionId, candidateVersion, action)` when appending. A later correction increments `correctionCount`; a successful independent reuse increments `reuseCount`. `forcedReadPass` and `naturalSelectionPass` must be boolean or `unknown`, never inferred from installation alone. `runner` must identify the actual executor and model context (for example `pilotdeck-native` or `codex-offline`).

Keep the ledger append-only. A correction creates a new record; do not rewrite earlier evidence.
