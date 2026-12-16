---
name: skill-evolve-resolve-scope
description: Convert a natural-language skill-evolution request and scored sessions into an explicit session and subtask scope.
---

# Resolve Scope

Read `run.md`, `candidates.md`, and the user's latest request. Resolve:

- projects and session ids;
- selected subtasks, if already named;
- task-type hints;
- the default rule used;
- exclusions and unresolved questions.

Enforce the run-wide output cap before handing off: select at most five task
types. Group subtasks that share the same technical action, failure mode, and
verification boundary; do not create separate types for generic evidence,
verification, reporting, or honesty concerns. Prefer a type that can change code
correctness or prevent a repeated defect. Record any dropped or merged type and
the reason in `scope.md`.

Write `<work>/scope.md` with `kind: evolution-scope`, `mode`, `sessions`, `subtasks`, `taskTypes`, `defaultApplied`, and `next-action`.

Preserve the verbatim source request in a frozen case input before drafting. A selected subtask must have an explicit label and boundary; passing it does not imply the original task passed. Record changes to the requested objective as a new case, never as a replacement for the original.

Use current-project top 10 scored sessions when the user gave no session. Use all eligible subtasks when no subtask was named. In interactive mode, set `status: needs-input` and ask one concise scope question before continuing. In auto mode, proceed when defaults fully resolve the request.
