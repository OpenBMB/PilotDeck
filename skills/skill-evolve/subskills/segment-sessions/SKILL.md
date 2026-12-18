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

## 2. Lossless Trajectory Segmentation & Setup-Folding (D7 Coverage)

While reading chunks `1/N..N/N`, partition each session's full turn range `1..T` into at most $K=8$ contiguous, non-overlapping 1-based inclusive segments `[start, end]` with **zero gaps and zero overlaps** (`first.start == 1`, `last.end == T`, `next.start == prev.end + 1`):

- **Setup / Discovery Folding Rule (from ExpeDistillation)**: **NEVER** give repo orientation, directory probing, environment setup, or initial doc discovery their own standalone segment. Fold setup/discovery turns into the nearest real capability segment so turn coverage stays complete (`1..T`) while the segment's `label` and `description` name the **real technical capability**, not the setup.
- **Zero Dropped User Corrections**: Every non-empty user request or correction MUST fall inside a segment whose `description` and table row capture that user intent (never collapse an entire multi-topic session into one coarse summary block).
- For every segment record:
  - `start`, `end` (integers, 1-based inclusive), `label` (short domain-mechanism capability phrase), `description` (observable entry state + general goal), `success` (boolean: whether this segment's own goal succeeded), plus in Markdown: **User Prompts & Corrections**, **Skill Read Log**, **Errors & Retries**, and **Outcome**.

## 3. Output Artifacts (`<work>/segments.json` + `<work>/segments.md`) & D7 Validation

1. Write `<work>/segments.json` (`{ "sessions": [{ "session_id", "total_turns", "chunks_read", "total_chunks", "segments": [{ "start", "end", "label", "description", "success" }] }] }`).
2. Run the deterministic D7 validator:
   ```bash
   node "$VALIDATE_SEGMENTS" <work>/segments.json
   ```
   Confirm `"ok": true` (zero gaps, zero overlaps, `chunks_read == total_chunks` for every session). If `"ok": false`, fix the missing turns or overlaps before proceeding.
3. Write `<work>/segments.md` covering **all** selected sessions with a Coverage Ledger and per-segment table.

Only proceed to `extract-stages-evidence` once `node "$VALIDATE_SEGMENTS" <work>/segments.json` returns `"ok": true`.
