---
name: skill-evolve-behavior-eval
description: Compare a candidate skill against a no-skill baseline on the same real request using paired agentic evaluation.
---

# Behavior Evaluation

For each eligible case, create two fresh general-purpose subagents with the same request, input, background, model settings, and available tools:

1. Baseline: do not read or use the candidate skill.
2. With skill: read the candidate `SKILL.md` and follow it.

### Lightweight Executable Workspace Requirement

For any skill targeting coding, debugging, refactoring, testing, or runtime contracts,
`behavior-eval` MUST run in **lightweight disposable workspace mode** (not prose-only
`written deliverable` mode):

1. Build a minimal self-contained fixture under `<work>/fixtures/<slug>/<case-id>/`
   (1–3 small source files plus a fast local acceptance test, e.g. `node --test`,
   completing in < 2s with no network or external side effects).
2. Verify **fail-before-fix**: run the fixture's acceptance test before either arm starts
   and confirm it fails for the real defect class.
3. Copy the fixture into two separate clean directories (`<work>/eval/<slug>/<case-id>/baseline/`
   and `.../with-skill/`) and launch the paired fresh subagents **in parallel** (emit both subagent calls in the same turn) against their own copy. Keep subagent prompts and final reports concise so neither arm wastes turns on verbose essays.
4. **Anti-spoilering**: write the request as a realistic user prompt; do NOT spell out
   the hidden defect, edge case, or skill rule in the prompt text.
5. Grade both arms primarily by **actual executable test pass/fail and workspace diff**
   (whether the arm edited code and turned the failing test green without breaking
   existing behavior), not by prose report style.

Reserve `written deliverable` mode strictly for genuinely non-code tasks (e.g., pure
writing or communication). Never edit the user's real source repository, send messages,
push code, delete business files, or perform external side effects. Record the execution
mode, fixture path, pre-edit test result, and post-edit test results in the report.

Freeze the criteria and trial budget before observing either arm. Use a separate judge or observable verifier. In the baseline, exclude the candidate and its rules, discovery outputs, test answers, and treatment outputs. Match tool access and record context/model settings that cannot be controlled. If treatment is instructed to read the skill, label it `forced-read`; natural selection is not measured. Do not increase the trial count until a preferred result appears.

Save one shared task/input file and scoring contract before either run. Use fresh sessions and separate project skill directories; the baseline must not discover the candidate through the skill catalog. Give both arms identical common instructions, adding only the candidate path to treatment. Neither arm reads the other arm's output.

Each criterion is PASS only with a matching observation, FAIL only with contradictory evidence, and UNKNOWN when untested or evidence is insufficient. Key dispatch, source code, and an author's success claim alone do not demonstrate runtime behavior. Report PASS/total and UNKNOWN separately; UNKNOWN never earns a pass. Missing required observations prevent complete acceptance. Record contract violations as INVALID rather than treating them as model quality.

Treat analysis paralysis as a draft defect: if the with-skill agent abandons an
available local implementation, makes zero edits while only analyzing or asking
for context, or turns a recoverable unknown into a refusal, mark the draft for
revision. Also mark defects when the skill adds lengthy process, unrequested
files, or extra rounds without improving acceptance criteria. Check that the
candidate does not overlap another skill's trigger words or repeat its rules.

For repeated evaluation, run every requested repetition for every arm and case with
fresh sessions. Pre-register whether a missing, timed-out, invalid, or unscorable
repetition makes that case mean `UNKNOWN`; do not silently remove it. Preserve a
per-repetition row with score, criterion statuses, completion reason, selected/read/
applied trace facts, input/output/cache/total tokens, and cost. Compute means only
after those rows are frozen, and report baseline and forced-read means side by side.
Use `ceiling` when baseline already satisfies all required criteria; a treatment tie
is not an improvement. Natural-selection traces are separate and never substituted
for forced-read evidence.

Before judging quality, verify the candidate is generic: no case names, source paths,
line numbers, exact thresholds, rubric language, answer fragments, or topic-triggered
conclusions. A contract violation is an invalid run, not a quality point.

Write `<work>/<slug>/behavior-eval.md` with:

- case id and candidate version;
- baseline result and criteria;
- with-skill result and criteria;
- delta: `improved`, `unchanged`, `regressed`, or `inconclusive`;
- whether the skill was selected, read, and applied;
- confounders such as missing input, tool failure, or different model context;
- next action.

Use at least one paired case when input is recoverable. More cases may be added when the result is noisy. Do not claim causality when the two runs did not receive equivalent context.
