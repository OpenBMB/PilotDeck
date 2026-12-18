---
name: skill-evolve-segment-sessions
description: Read every chunk (1/N through N/N) of each selected raw session transcript without skipping tail turns, and partition each full trajectory into contiguous topic/phase segments with user corrections, errors, and skill read logs.
---

# Segment Sessions (Full-Transcript Reading & Partitioning)

Read `<work>/candidates.md` and process **EVERY** selected session from start to finish before any stage extraction begins.

**Diagnosis Isolation Rule**: Do NOT read `student-profile.md` during this step.

## 1. Mandatory Full-Chunk Reading (Zero Skipped Chunks)

For each selected `<sessionId>` in `<work>/candidates.md`:

1. Read Chunk 1 via:
   ```bash
   node "$SESSIONS" read <sessionId> --source auto --chunk-size 25 --chunk 1 --tool-chars 1200
   ```
2. Check the `chunk: 1/N` and `turns: T` header lines.
3. **Read EVERY remaining chunk `2/N, 3/N, ..., N/N`** sequentially (or in parallel batches) until you have read **100% of chunks (`N/N`)** for every selected session.
   - **NEVER** stop after `chunk 1/N` — early chunks mostly contain repo orientation, while decisive user corrections and implementation defects usually occur in middle and late chunks.
   - **NEVER** write ad-hoc Python/Node JSONL parsers; always reuse `$SESSIONS`.

## 2. Lossless Trajectory Segmentation

While reading chunks `1/N..N/N`, partition each session's full turn range `1..T` into contiguous, non-overlapping segments whenever the user shifts task, subsystem, or phase. For every segment record:

- **Turn Range**: `Turn <start>–<end>`
- **Subsystem / Technical Topic**: Concrete domain mechanism or component touched (never vague labels like "general work")
- **User Prompts & Corrections**: Verbatim or near-verbatim user requests, redirections, and constraints
- **Skill Read Log**: Exact `read_skill` / `SKILL.md` opens and the turn numbers where they occurred (or `None`)
- **Errors & Retries**: Concrete tool/test failures, non-zero exit codes, or rejected attempts
- **Outcome**: Accepted code/config change, unresolved blocker, or pure Q&A

## 3. Output Artifact (`<work>/segments.md`)

Write `<work>/segments.md` covering **all** selected sessions:

```markdown
# Full-Session Segmentation

## Coverage Ledger
| Session ID | Total Turns | Chunks Read | Complete? |
| :--- | :---: | :---: | :---: |
| `<sessionId>` | 42 | `2/2` | YES |

## Session: `<sessionId>`
| Segment | Turns | Subsystem / Topic | User Prompts & Corrections | Skills Read | Errors / Retries | Outcome |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| S1-1 | 1–8 | ... | ... | None | ... | ... |
| S1-2 | 9–24 | ... | ... | ... | ... | ... |
```

Only proceed to `extract-stages-evidence` once **every** selected session has `Complete? = YES` (`N/N` chunks read) in `<work>/segments.md`.
