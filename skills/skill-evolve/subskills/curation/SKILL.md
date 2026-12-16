---
name: skill-evolve-curation
description: Propose deduplication, conflict handling, low-value removal, grouping, and regression checks for evolved skills.
---

# Curation

Read all evaluated drafts, `skill-plan.md`, `decision.md`, and the relevant existing skills. Produce `<work>/curation.md` with:

- similar skill groups;
- conflicting skill pairs and the condition that separates them;
- low-value candidates with evidence;
- proposed merge, keep, delete, split, or group action;
- exact source versions and allowed scope;
- regression cases for every behavior-changing merge or replacement.

Before proposing keep/add, build a **trigger-overlap and negative-routing matrix**
across all candidate and existing descriptions. Check each candidate against:
1. sibling candidates' prompts (merge or narrow any pair whose wording would route
   the same request to both);
2. 2–3 unrelated ordinary coding prompts (negative samples) — if a candidate's
   `description` is broad enough to trigger on routine coding, debugging, testing, or
   reporting tasks, narrow it with an explicit "Do not use for..." boundary or reject it.

Reject any candidate whose `evaluation.md` did not pass the strict lift gate (`delta:
improved`). Enforce the run-wide maximum of five resulting skills (preferring 1–3
high-precision skills; 0 installed skills is valid if none clears the lift gate) and
prefer the smaller skill when two candidates have equivalent coverage.

Use summaries for candidate recall, then read full bodies and resources before proposing a merge. Do not treat missing usage data as proof of low value. Curation only produces proposals; it never writes the installed skill and never bypasses evaluation.
