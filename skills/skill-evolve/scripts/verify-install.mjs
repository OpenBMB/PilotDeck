#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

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

export function verifyInstall({ before, after, evaluated, allowedScope = [] }) {
  const result = {
    ok: true,
    beforeSha256: sha256(before),
    afterSha256: sha256(after),
    evaluatedSha256: sha256(evaluated),
    errors: [],
  };
  if (result.afterSha256 !== result.evaluatedSha256) {
    result.ok = false;
    result.errors.push("after does not match the evaluated SKILL.md byte-for-byte");
  }
  const oldDoc = parseDocument(before);
  const newDoc = parseDocument(after);
  const scopes = allowedScope.map((scope) => scope.trim()).filter(Boolean);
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
  if (!args.before || !args.after || !args.evaluated) {
    console.error("Usage: verify-install.mjs --before FILE --after FILE --evaluated FILE [--allowed-scope '## Section > ### Subsection']");
    process.exitCode = 2;
  } else {
    try {
      const result = verifyInstall({
        before: args.before,
        after: args.after,
        evaluated: args.evaluated,
        allowedScope: args["allowed-scope"]?.split(",") || [],
      });
      console.log(JSON.stringify(result, null, 2));
      if (!result.ok) process.exitCode = 1;
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
