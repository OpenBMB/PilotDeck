#!/usr/bin/env node

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { validateSegmentsFile } from "./validate-segments.mjs";

function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function parseDocument(file) {
  const text = readFileSync(file, "utf8");
  const lines = text.split(/\r?\n/);
  let index = 0;
  let frontmatter = "";
  if (lines[0] === "---") {
    const end = lines.indexOf("---", 1);
    if (end < 0) throw new Error(`${file}: unterminated frontmatter`);
    frontmatter = lines.slice(0, end + 1).join("\n");
    index = end + 1;
  }
  const nodes = new Map();
  const stack = [];
  let preamble = [];
  let current;
  for (; index < lines.length; index += 1) {
    const line = lines[index];
    const match = /^(#{1,6})\s+(.+?)\s*$/.exec(line);
    if (match) {
      const level = match[1].length;
      while (stack.length && stack.at(-1).level >= level) stack.pop();
      const path = [...stack.map((item) => item.label), match[2]].join(" > ");
      if (nodes.has(path)) throw new Error(`${file}: duplicate heading path "${path}"`);
      current = { path, level, label: match[2], lines: [line] };
      nodes.set(path, current);
      stack.push(current);
    } else if (current) {
      current.lines.push(line);
    } else {
      preamble.push(line);
    }
  }
  return {
    file,
    bytes: sha256(file),
    frontmatter,
    preamble: preamble.join("\n").trim(),
    nodes: new Map([...nodes].map(([key, node]) => [key, node.lines.join("\n").trim()])),
  };
}

function within(path, scopes) {
  return scopes.some((scope) => path === scope || path.startsWith(`${scope} > `));
}

function normalizeScope(scope) {
  return scope
    .split(">")
    .map((part) => part.trim().replace(/^#{1,6}\s+/, ""))
    .filter(Boolean)
    .join(" > ");
}

function validateFrontmatter(frontmatter) {
  const errors = [];
  if (!frontmatter || !frontmatter.startsWith("---\n") || !frontmatter.endsWith("\n---")) {
    errors.push("missing YAML frontmatter block (--- ... ---)");
    return errors;
  }
  const body = frontmatter.split(/\r?\n/).slice(1, -1);
  const nameLine = body.find((line) => /^name:\s*/.test(line));
  const descLine = body.find((line) => /^description:\s*/.test(line));
  if (!nameLine || !/^name:\s*\S+/.test(nameLine) || /^name:\s*[>|]/.test(nameLine)) {
    errors.push("frontmatter must include a single-line non-empty name field");
  }
  if (!descLine || !/^description:\s*\S+/.test(descLine) || /^description:\s*[>|]/.test(descLine)) {
    errors.push("frontmatter must include a single-line non-empty description field");
  }
  if (body.some((line) => /^\s+\S/.test(line))) {
    errors.push("frontmatter must not contain multi-line indented YAML values");
  }
  return errors;
}

function validateBodyHygiene(rawText) {
  const errors = [];
  if (/(?:\/Users\/|\/home\/|\/private\/tmp\/)/.test(rawText)) {
    errors.push("skill body must not contain hardcoded machine/session absolute paths (/Users/, /home/, /private/tmp/)");
  }
  if (/\b(?:commit|baseline|HEAD|ref|TS)\s+[0-9a-f]{7,40}\b/i.test(rawText)) {
    errors.push("skill body must not contain hardcoded historical commit hashes");
  }
  return errors;
}

function validateReferences(afterPath, rawText) {
  const errors = [];
  const skillDir = dirname(afterPath);
  const refsDir = join(skillDir, "references");
  const explicitMatches = [...rawText.matchAll(/\breferences\/([A-Za-z0-9._/-]+)/g)];
  const mentionsRefsDir = /\breferences\//.test(rawText);
  if (!mentionsRefsDir) return errors;
  if (!existsSync(refsDir) || !statSync(refsDir).isDirectory()) {
    errors.push(`skill mentions references/ but ${refsDir} does not exist`);
    return errors;
  }
  const files = readdirSync(refsDir).filter((name) => {
    const p = join(refsDir, name);
    return statSync(p).isFile() && statSync(p).size > 0;
  });
  if (files.length === 0) {
    errors.push(`skill mentions references/ but ${refsDir} has no non-empty files`);
  }
  for (const match of explicitMatches) {
    const rel = match[1].replace(/[.,:;)`'"]+$/, "");
    if (!rel) continue;
    const target = join(refsDir, rel);
    if (!existsSync(target) || !statSync(target).isFile() || statSync(target).size === 0) {
      errors.push(`skill references missing or empty file: references/${rel}`);
    }
  }
  return errors;
}

export function verifyInstall({ before, after, evaluated, allowedScope = [], expectedRoot, segments }) {
  const result = {
    ok: true,
    beforeSha256: before ? sha256(before) : null,
    afterSha256: sha256(after),
    evaluatedSha256: sha256(evaluated),
    errors: [],
  };
  if (/[/\\]\.pilotdesk[/\\]/i.test(after)) {
    result.ok = false;
    result.errors.push(`misspelled install directory (.pilotdesk instead of .pilotdeck): ${after}`);
  }
  if (expectedRoot && !after.startsWith(expectedRoot)) {
    result.ok = false;
    result.errors.push(`after path ${after} is outside expectedRoot ${expectedRoot}`);
  }
  if (result.afterSha256 !== result.evaluatedSha256) {
    result.ok = false;
    result.errors.push("after does not match the evaluated SKILL.md byte-for-byte");
  }
  const newDoc = parseDocument(after);
  for (const err of validateFrontmatter(newDoc.frontmatter)) {
    result.ok = false;
    result.errors.push(err);
  }
  const parentDir = basename(dirname(after));
  if (/^v\d+$/i.test(parentDir)) {
    result.ok = false;
    result.errors.push(`installed SKILL.md must be at skills/<slug>/SKILL.md, not nested inside version directory ${parentDir}/: ${after}`);
  } else if (/[/\\]skills[/\\]/i.test(after)) {
    const nameMatch = newDoc.frontmatter.match(/^name:\s*(\S+)\s*$/m);
    if (nameMatch && nameMatch[1] !== parentDir) {
      result.ok = false;
      result.errors.push(`installed directory name (${parentDir}) must match frontmatter name (${nameMatch[1]}): ${after}`);
    }
  }
  const rawAfter = readFileSync(after, "utf8");
  for (const err of validateBodyHygiene(rawAfter)) {
    result.ok = false;
    result.errors.push(err);
  }
  for (const err of validateReferences(after, rawAfter)) {
    result.ok = false;
    result.errors.push(err);
  }
  if (segments) {
    if (!existsSync(segments)) {
      result.ok = false;
      result.errors.push(`segments file not found: ${segments}`);
    } else {
      const segResult = validateSegmentsFile(segments);
      if (!segResult.ok) {
        result.ok = false;
        for (const err of segResult.errors) {
          result.errors.push(`segments validation failed: ${err}`);
        }
      }
    }
  }
  if (!before) return result;
  const oldDoc = parseDocument(before);
  const scopes = allowedScope.map(normalizeScope).filter(Boolean);
  if (oldDoc.frontmatter !== newDoc.frontmatter && !scopes.includes("frontmatter")) {
    result.ok = false;
    result.errors.push("frontmatter changed outside allowedScope");
  }
  if (oldDoc.preamble !== newDoc.preamble && !scopes.includes("preamble")) {
    result.ok = false;
    result.errors.push("preamble changed outside allowedScope");
  }
  const paths = new Set([...oldDoc.nodes.keys(), ...newDoc.nodes.keys()]);
  for (const path of paths) {
    const oldValue = oldDoc.nodes.get(path);
    const newValue = newDoc.nodes.get(path);
    if (oldValue === undefined || newValue === undefined) {
      if (!within(path, scopes)) {
        result.ok = false;
        result.errors.push(`section added/deleted outside allowedScope: ${path}`);
      }
      continue;
    }
    if (oldValue !== newValue && !within(path, scopes)) {
      result.ok = false;
      result.errors.push(`section changed outside allowedScope: ${path}`);
    }
  }
  return result;
}

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!key.startsWith("--")) continue;
    args[key.slice(2)] = argv[++index];
  }
  return args;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.after || !args.evaluated) {
    console.error("Usage: verify-install.mjs [--before FILE] --after FILE --evaluated FILE [--segments FILE] [--expected-root DIR] [--allowed-scope 'Section > Subsection']");
    process.exitCode = 2;
  } else {
    try {
      const result = verifyInstall({
        before: args.before,
        after: args.after,
        evaluated: args.evaluated,
        allowedScope: args["allowed-scope"]?.split(",") || [],
        expectedRoot: args["expected-root"],
        segments: args.segments,
      });
      console.log(JSON.stringify(result, null, 2));
      if (!result.ok) process.exitCode = 1;
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
