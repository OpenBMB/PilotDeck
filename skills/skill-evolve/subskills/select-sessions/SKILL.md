---
name: skill-evolve-select-sessions
description: Automatically rank and select past conversations with high skill evolution value based on explicit user corrections, task recurrence, and recoverable artifacts, while filtering unrecoverable sessions or irreversible side effects.
---

# Select Sessions

Select 1 to 5 high-value conversation sessions for skill evolution. If the user already provided specific session IDs or queries, or instructed to use all sessions in `CODEX_SESSIONS_ROOT`, honor that first. Otherwise, run automatic value scoring.

## 1. List Available Sessions

Run:

```bash
node "$SESSIONS" list --all --source auto --limit 50
```

Add `--query "<keywords>"` when the user mentions a specific domain or topic. **Never** write ad-hoc Python/Node scripts to parse JSONL transcripts — always reuse `$SESSIONS`.

## 2. Heuristic Value Scoring

For candidate sessions, read raw transcripts in lossless turn chunks using:

```bash
node "$SESSIONS" read <sessionId> --source auto --chunk-size 25 --chunk 1 --tool-chars 1200
```

Use `--chunk 2`, `--chunk 3`, or `--turns <start>-<end>` to read additional slices of long sessions. While scanning raw chunks, focus on four high-signal anchors without dropping context:
- **Verbatim user prompts & corrections** (redirections, constraints, recurring preferences);
- **Skill reads** (`read_skill` / `SKILL.md` opens and which turns they occurred in);
- **Tool errors & retries** (non-zero exit codes, failed assertions, denied/rejected calls);
- **Final accepted outcomes** (what the user confirmed or merged).

Score each session using these evidence-based rules:

- **Explicit User Correction (+3 per occurrence, max +9)**: User redirected or corrected the assistant (e.g., "不要用...", "改用...", "应该检查..."). Highest-value signal for skill evolution.
- **Task / Preference Recurrence (+3)**: The user states a durable workflow preference or the same recurring task type appears.
- **Recoverable Input & Accepted Output (+2)**: The prompt input is concrete and the assistant's final response was accepted.
- **Severe Context Loss / Unrecoverable Input (-3)**: Key files, clipboard contents, or image inputs are completely missing from the transcript, preventing reproducibility.
- **Irreversible External Side Effects (-3)**: Actions involving sending emails, pushing to remote repos, deleting cloud databases, or payment transactions that cannot be safely re-evaluated.
- **Self-Evolution Runs (Automatically Excluded)**: `sessions.mjs list` deterministically filters out the currently running `/skill-evolve` session and prior `skill-evolve` runs by default (matching `/skill-evolve` prompts, `read_skill("skill-evolve")` calls, `.pilotdeck/skill-evolve/*/run.md` writes, or `sessions.mjs` invocations). Never select or score a self-evolution session even if encountered manually.

## 3. Output Artifact

Write `<work>/candidates.md`. **Full-Pool Coverage Rule**: Every non-meta session returned by `sessions.mjs list --all --source auto` MUST appear in the table below with its score and an explicit `Selected` or `Excluded (<reason>)` decision — never silently skip sessions in the pool.

```markdown
# Session Candidates

| Session ID | Score | Source Project | Key Triggers / Corrections | Recommendation |
| :--- | :---: | :--- | :--- | :--- |
| `<sessionId>` | 8 | `<projectName>` | Verbatim correction: "..." | Selected |
| `<sessionId>` | 5 | `<projectName>` | Repeated task pattern | Selected |
| `<sessionId>` | -1 | `<projectName>` | Missing input files | Excluded |

## Selected Scope
- Target Sessions: `[<id_1>, <id_2>]`
- Total Eligible: 2
```

In interactive mode or when ambiguous, show the top candidates and ask for confirmation before proceeding. In automatic / headless mode, select all eligible positive-scoring sessions (up to 5, or all sessions in the isolated pool when requested).
