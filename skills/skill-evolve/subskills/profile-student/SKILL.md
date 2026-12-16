---
name: skill-evolve-profile-student
description: Maintain and update the cumulative student capability profile from diagnosed failure weaknesses, providing model-specific boundary constraints for skill authors.
---

# Profile Student

Read the diagnostic weakness notes from all `<work>/evidence/*.md` files and merge them into the persistent student profile `<project root>/.pilotdeck/skill-evolve/student-profile.md` (and copy to `<work>/student-profile.md`).

## 1. Role of the Student Profile

The student profile represents the executing model's observed cognitive and behavioral boundaries:
- **What it reliably carries out**: primitive tools, focused edits, standard verification commands.
- **Where it repeatedly struggles**: overlooking entry cues written in abstract jargon, analysis paralysis when external layers are absent, skipping boundary checks, silent fallbacks.
- **Guidance for skill authoring**: Skill authors in `draft-evolve` read the profile to keep triggers recognizable and steps executable. **Diagnosis in `extract-stages-evidence` never reads the profile** (preventing confirmation bias across rounds).

## 2. Merging Weakness Notes

For each `Demonstrated Weakness` extracted in the evidence cards:
1. Filter out one-off accidental typos or environment glitches.
2. Retain **durable, recurring patterns** that hold beyond a single task.
3. Remove duplicates and contradictions; keep concise, one-line actionable constraints.

## 3. Profile Format

Write `<work>/student-profile.md` (and update `<project root>/.pilotdeck/skill-evolve/student-profile.md`):

```markdown
# Student Profile

## Verified Capabilities
- ...

## Known Model Blindspots & Execution Limits
- **<Pattern>**: <concise recurring failure mode>

## Authoring Guards (Mandatory for Draft-Evolve)
1. Anchor triggers in concrete observable entry signals rather than abstract architecture jargon.
2. Keep steps actionable and verify with executable local checks.
3. Prevent zero-edit analysis paralysis when local editable code and tests exist.
```
