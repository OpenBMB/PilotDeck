import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = join(process.cwd(), "skills", "skill-evolve");
const orchestrator = join(root, "SKILL.md");
const subskills = readdirSync(join(root, "subskills"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => join(root, "subskills", entry.name, "SKILL.md"));

test("skill-evolve exposes one top-level skill and internal stage modules", () => {
  assert.equal(existsSync(orchestrator), true);
  assert.equal(subskills.length, 12);
  assert.equal(subskills.every((path) => existsSync(path)), true);
});

test("each stage documents the Markdown handoff contract", () => {
  const documents = [orchestrator, ...subskills].map((path) => readFileSync(path, "utf8"));
  for (const document of documents) {
    assert.match(document, /^---\nname: [^\n]+\ndescription: [^\n]+\n---/);
  }
  assert.match(readFileSync(orchestrator, "utf8"), /candidates\.md/);
  assert.match(readFileSync(orchestrator, "utf8"), /evidence/);
  assert.match(readFileSync(orchestrator, "utf8"), /skill-plan\.md/);
  assert.match(readFileSync(orchestrator, "utf8"), /decision\.md/);
  assert.match(readFileSync(orchestrator, "utf8"), /behavior-eval/);
  assert.match(readFileSync(orchestrator, "utf8"), /curation\.md/);
  assert.match(readFileSync(orchestrator, "utf8"), /feedback-ledger/);
  assert.match(readFileSync(orchestrator, "utf8"), /install-report\.md/);
});

test("behavior evaluation distinguishes written answers from isolated runnable artifacts", () => {
  const behavior = readFileSync(join(root, "subskills", "behavior-eval", "SKILL.md"), "utf8");
  assert.match(behavior, /separate empty directories/);
  assert.match(behavior, /Freeze the criteria and trial budget/);
  assert.match(behavior, /forced-read/);
  assert.match(behavior, /written answer is not evidence/);
});
