---
name: skill-evolve-profile-student
description: Maintain and update the cumulative student capability profile from diagnosed failure weaknesses, providing model-specific boundary constraints for skill authors.
---

# Profile Student

Read the diagnostic weakness notes from all `<work>/evidence/*.md` files and merge them into the persistent student profile `<project root>/.pilotdeck/skill-evolve/student-profile.md` (or `<work>/student-profile.md` if running locally).

## 1. Role of the Student Profile

The student profile represents the executing model's observed cognitive and behavioral boundaries:
- **What it reliably carries out**: primitive tools, single-file edits, standard commands.
- **Where it repeatedly struggles**: complex multi-pipe bash commands, silent failure recovery, missing boundary validations, over-interpreting vague instructions.
- **Guidance for skill authoring**: Skill authors read the profile to keep steps within what this model can actually execute. **Diagnosis itself never reads the profile** (preventing confirmation bias across rounds).

## 2. Merging Weakness Notes

For each `Demonstrated Weakness` extracted in the evidence cards:
1. Filter out one-off accidental typos or environment glitched items.
2. Retain **durable, recurring patterns** that hold beyond a single task.
3. Group into concise, actionable constraints (one line per item).

## 3. Profile Format

Write `<work>/student-profile.md`:

```markdown
# Student Profile

## Verified Capabilities
- Reliably parses standard JSON and YAML outputs.
- Can perform isolated single-file replacement edits.
- Correctly executes single-line non-interactive shell commands.

## Known Model Blindspots & Execution Limits
- **Exit Code Neglect**: Tendency to proceed after command errors without checking `$?` or stderr.
- **Overconfidence in Complex Regex**: Frequently fails on nested regex/sed patterns; prefers step-by-step python scripts.
- **Blind Assumption on Dependencies**: Often assumes CLI tools (e.g., `jq`, `ripgrep`) are pre-installed instead of checking with `command -v`.
- **Parameter Drift in Long Context**: Tends to omit optional keyword arguments when context grows beyond 10k tokens.

## Authoring Guards (Mandatory for Draft-Evolve)
1. Always require explicit verification signals (`command -v ... || fallback`).
2. Decompose composite operations into at most 3-7 discrete, verified steps.
3. For multi-step commands, enforce: "When <condition>, do <action>; verify <signal>; if fails, <fallback>".
```
