#!/usr/bin/env node

// Deterministic D7 structural validator for session segmentation (ExpeDistillation).
//   node validate-segments.mjs <segments.json> [--max-k 8]
//
// Expected JSON format:
// {
//   "sessions": [
//     {
//       "session_id": "...",
//       "total_turns": 21,
//       "chunks_read": 1,
//       "total_chunks": 1,
//       "segments": [
//         { "start": 1, "end": 10, "label": "...", "description": "...", "success": true }
//       ]
//     }
//   ]
// }

import { readFileSync } from "node:fs";

const isInt = (v) => typeof v === "number" && Number.isInteger(v);

export function validateSessionSegments(session, maxK = 8) {
  const errors = [];
  const sid = session?.session_id || "<unknown>";
  const totalTurns = session?.total_turns;
  if (!isInt(totalTurns) || totalTurns < 1) {
    errors.push(`${sid}: total_turns must be a positive integer`);
    return errors;
  }
  if (isInt(session?.total_chunks) && isInt(session?.chunks_read) && session.chunks_read < session.total_chunks) {
    errors.push(`${sid}: incomplete chunk coverage (${session.chunks_read}/${session.total_chunks})`);
  }
  const segs = session?.segments;
  if (!Array.isArray(segs) || segs.length === 0) {
    errors.push(`${sid}: segments must be a non-empty array`);
    return errors;
  }
  if (segs.length > maxK) {
    errors.push(`${sid}: ${segs.length} segments exceed max K=${maxK}`);
  }

  let boundariesOk = true;
  const parsed = [];
  for (let i = 0; i < segs.length; i += 1) {
    const seg = segs[i];
    if (!seg || typeof seg !== "object") {
      errors.push(`${sid} segment[${i}]: must be an object`);
      boundariesOk = false;
      continue;
    }
    const { start, end, label, description, success } = seg;
    if (!isInt(start) || !isInt(end)) {
      errors.push(`${sid} segment[${i}]: start/end must be integers`);
      boundariesOk = false;
    } else if (start < 1 || end > totalTurns || start > end) {
      errors.push(`${sid} segment[${i}]: invalid 1-based inclusive range [${start}, ${end}] for total_turns=${totalTurns}`);
      boundariesOk = false;
    } else {
      parsed.push({ start, end, i });
    }
    if (typeof label !== "string" || !label.trim()) {
      errors.push(`${sid} segment[${i}]: label must be a non-empty string`);
    }
    if (typeof description !== "string" || !description.trim()) {
      errors.push(`${sid} segment[${i}]: description must be a non-empty string`);
    }
    if (typeof success !== "boolean") {
      errors.push(`${sid} segment[${i}]: success must be a boolean`);
    }
  }

  if (boundariesOk && parsed.length) {
    parsed.sort((a, b) => a.start - b.start);
    if (parsed[0].start !== 1) {
      errors.push(`${sid}: first segment starts at ${parsed[0].start}, expected 1`);
    }
    if (parsed.at(-1).end !== totalTurns) {
      errors.push(`${sid}: last segment ends at ${parsed.at(-1).end}, expected ${totalTurns}`);
    }
    for (let i = 1; i < parsed.length; i += 1) {
      const prev = parsed[i - 1];
      const cur = parsed[i];
      if (cur.start <= prev.end) {
        errors.push(`${sid}: overlap between [${prev.start},${prev.end}] and [${cur.start},${cur.end}]`);
      } else if (cur.start > prev.end + 1) {
        errors.push(`${sid}: gap between turn ${prev.end} and turn ${cur.start}`);
      }
    }
  }
  return errors;
}

export function validateSegmentsFile(filePath, maxK = 8) {
  const data = JSON.parse(readFileSync(filePath, "utf8"));
  const sessions = Array.isArray(data) ? data : data?.sessions;
  if (!Array.isArray(sessions) || sessions.length === 0) {
    return { ok: false, sessionsChecked: 0, errors: ["sessions array is missing or empty"] };
  }
  const errors = sessions.flatMap((s) => validateSessionSegments(s, maxK));
  return { ok: errors.length === 0, sessionsChecked: sessions.length, errors };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const filePath = args.find((a) => !a.startsWith("--"));
  const kIdx = args.indexOf("--max-k");
  const maxK = kIdx >= 0 ? Number(args[kIdx + 1]) : 8;
  if (!filePath) {
    console.error("Usage: validate-segments.mjs <segments.json> [--max-k 8]");
    process.exitCode = 2;
  } else {
    try {
      const result = validateSegmentsFile(filePath, maxK);
      console.log(JSON.stringify(result, null, 2));
      if (!result.ok) process.exitCode = 1;
    } catch (err) {
      console.error(err.message);
      process.exitCode = 1;
    }
  }
}
