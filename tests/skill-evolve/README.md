# Skill Evolve contracts

The workflow is driven by `skills/skill-evolve/SKILL.md`. Its machine-readable boundary is the Markdown artifact frontmatter and the stage-specific files under a run directory:

`run.md`, `candidates.md`, `scope.md`, `subtasks.md`, `skill-plan.md`, `evaluation.md`, and `install-report.md`.

The transcript reader remains independently testable because it has no dependency on the agentic stages.
