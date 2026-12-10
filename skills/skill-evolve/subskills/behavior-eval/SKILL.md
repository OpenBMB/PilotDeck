---
name: skill-evolve-behavior-eval
description: Compare a candidate skill against a no-skill baseline on the same real request using paired agentic evaluation.
---

# Behavior Evaluation

For each eligible case, create two fresh general-purpose subagents with the same request, input, background, model settings, and available tools:

1. Baseline: do not read or use the candidate skill.
2. With skill: read the candidate `SKILL.md` and follow it.

Default to written deliverables without file modifications. When the user authorizes a runnable artifact test, give both agents separate empty directories under `<work>` and the same build/test envelope. They may write and execute only disposable local fixtures there, install local dependencies, and start local preview servers for testing. Do not edit the user's source files, send messages, push code, delete business files, or perform other external actions. Record this execution mode and its paths in the report; a written answer is not evidence that an application runs. Check the same criteria against both outputs.

Freeze the criteria and trial budget before observing either arm. Use a separate judge or observable verifier. In the baseline, exclude the candidate and its rules, discovery outputs, test answers, and treatment outputs. Match tool access and record context/model settings that cannot be controlled. If treatment is instructed to read the skill, label it `forced-read`; natural selection is not measured. Do not increase the trial count until a preferred result appears.

Save one shared task/input file and scoring contract before either run. Use fresh sessions and separate project skill directories; the baseline must not discover the candidate through the skill catalog. Give both arms identical common instructions, adding only the candidate path to treatment. Neither arm reads the other arm's output.

Each criterion is PASS only with a matching observation, FAIL only with contradictory evidence, and UNKNOWN when untested or evidence is insufficient. Key dispatch, source code, and an author's success claim alone do not demonstrate runtime behavior. Report PASS/total and UNKNOWN separately; UNKNOWN never earns a pass. Missing required observations prevent complete acceptance. Record contract violations as INVALID rather than treating them as model quality.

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
