import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import test from "node:test";
import { verifyInstall } from "../../skills/skill-evolve/scripts/verify-install.mjs";

const root = join(process.cwd(), "skills", "skill-evolve");
const orchestrator = join(root, "SKILL.md");
const subskillNames = readdirSync(join(root, "subskills"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
const subskills = subskillNames.map((name) => join(root, "subskills", name, "SKILL.md"));

test("skill-evolve exposes the 7-step paper pipeline and excludes deprecated 12-step modules", () => {
  assert.equal(existsSync(orchestrator), true);
  assert.deepEqual(subskillNames, [
    "attribute-decision",
    "draft-evolve",
    "extract-stages-evidence",
    "install-skill",
    "mock-eval",
    "profile-student",
    "select-sessions",
  ]);
  assert.equal(subskills.every((path) => existsSync(path)), true);
  assert.equal(existsSync(join(root, "subskills", "behavior-eval")), false);
  assert.equal(existsSync(join(root, "subskills", "curation")), false);
});

test("each stage documents single-line frontmatter and the 7-step Markdown handoff contract", () => {
  const documents = [orchestrator, ...subskills].map((path) => readFileSync(path, "utf8"));
  for (const document of documents) {
    assert.match(document, /^---\nname: [^\n]+\ndescription: [^\n]+\n---/);
  }
  const main = readFileSync(orchestrator, "utf8");
  assert.match(main, /pipeline:\s*7-step-paper/);
  for (const artifact of ["candidates.md", "stages.md", "evidence", "student-profile.md", "decision.md", "eval-report.md", "install-report.md"]) {
    assert.match(main, new RegExp(artifact.replace(".", "\\.")));
  }
});

test("mock-eval enforces two-phase catalog recall/precision and natural-first sandbox adherence", () => {
  const mockEval = readFileSync(join(root, "subskills", "mock-eval", "SKILL.md"), "utf8");
  assert.match(mockEval, /Phase A/);
  assert.match(mockEval, /Catalog Recall/);
  assert.match(mockEval, /Negative Exclusion/);
  assert.match(mockEval, /Phase B/);
  assert.match(mockEval, /Natural-First/);
  assert.match(mockEval, /REVISE_TRIGGER/);
  assert.match(mockEval, /REVISE_BODY/);
  assert.match(mockEval, /Zero-Edit Paralysis/i);
});

test("draft-evolve enforces prefix-grounded triggers, action-first anti-paralysis, and routing cases", () => {
  const draft = readFileSync(join(root, "subskills", "draft-evolve", "SKILL.md"), "utf8");
  assert.match(draft, /Prefix-Grounded/i);
  assert.match(draft, /Anti-Paralysis/i);
  assert.match(draft, /Positive Recall/);
  assert.match(draft, /Negative Exclusion/);
});

test("sessions reader handles pilotdeck restore visibility, query, limit, and project filtering", () => {
  const home = mkdtempSync(join(tmpdir(), "skill-evolve-pilot-"));
  const project = join(home, "projects", "demo");
  mkdirSync(join(project, "chats"), { recursive: true });
  writeFileSync(join(project, ".cwd"), "/tmp/demo-project\n");
  const file = join(project, "chats", "session-a.jsonl");
  const rows = [
    { type: "accepted_input", sequence: 1, turnId: "t1", messages: [{ role: "user", content: [{ type: "text", text: "old mint request" }] }] },
    { type: "control_boundary", sequence: 2, boundary: { kind: "restore", visibleSequences: [1] } },
    { type: "accepted_input", sequence: 3, turnId: "t2", messages: [{ role: "user", content: [{ type: "text", text: "AgentCPM target" }] }] },
  ];
  writeFileSync(file, `${rows.map((row) => JSON.stringify(row)).join("\n")}\n{"truncated":`);
  const script = join(root, "scripts", "sessions.mjs");
  const result = spawnSync(process.execPath, [script, "list", "--source", "pilotdeck", "--all", "--query", "AgentCPM", "--project", "demo-project", "--exclude-session", "other"], {
    env: { ...process.env, PILOT_HOME: home },
    encoding: "utf8",
  });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /pilotdeck \| session-a/);
  assert.match(result.stdout, /old mint request/);
});

test("sessions reader parses codex rollout messages and exposes source", () => {
  const rootDir = mkdtempSync(join(tmpdir(), "skill-evolve-codex-"));
  const file = join(rootDir, "rollout.jsonl");
  const rows = [
    { type: "session_meta", payload: { session_id: "codex-1", cwd: "/tmp/mint-packages" } },
    { type: "event_msg", payload: { type: "user_message", message: "Please inspect Mint instructions" } },
    { type: "response_item", payload: { item: { type: "message", role: "assistant", content: [{ text: "I inspected the project." }] } } },
    { type: "response_item", payload: { item: { type: "function_call", name: "read_file", arguments: "{\"path\":\"README.md\"}" } } },
    { type: "response_item", payload: { item: { type: "function_call_output", output: "README contents" } } },
  ];
  writeFileSync(file, `${rows.map((row) => JSON.stringify(row)).join("\n")}\n{"partial":`);
  const script = join(root, "scripts", "sessions.mjs");
  const list = spawnSync(process.execPath, [script, "list", "--source", "codex", "--query", "Mint", "--limit", "30"], {
    env: { ...process.env, CODEX_SESSIONS_ROOT: rootDir },
    encoding: "utf8",
  });
  assert.equal(list.status, 0);
  assert.match(list.stdout, /codex \| codex-1/);
  const read = spawnSync(process.execPath, [script, "read", "codex-1", "--source", "codex", "--tool-chars", "20"], {
    env: { ...process.env, CODEX_SESSIONS_ROOT: rootDir },
    encoding: "utf8",
  });
  assert.equal(read.status, 0);
  assert.match(read.stdout, /source: codex/);
  assert.match(read.stdout, /Mint instructions/);
  assert.match(read.stdout, /\[tool_call\] read_file/);
});

test("verify-install enforces evaluated bytes and allowed heading scope", () => {
  const dir = mkdtempSync(join(tmpdir(), "skill-evolve-verify-"));
  const before = join(dir, "before.md");
  const after = join(dir, "after.md");
  const evaluated = join(dir, "evaluated.md");
  const original = "---\nname: demo\ndescription: Demo\n---\n\n## Rules\nkeep\n\n## Other\nsame\n";
  const changed = "---\nname: demo\ndescription: Demo\n---\n\n## Rules\nchanged\n\n## Other\nsame\n";
  writeFileSync(before, original);
  writeFileSync(after, changed);
  writeFileSync(evaluated, changed);
  assert.equal(verifyInstall({ before, after, evaluated, allowedScope: ["Rules"] }).ok, true);
  writeFileSync(after, changed.replace("description: Demo", "description: Changed"));
  assert.equal(verifyInstall({ before, after, evaluated, allowedScope: ["Rules"] }).ok, false);
  writeFileSync(after, changed.replace("description: Demo", "description: Demo").replace("## Other\nsame", "## New\nnew"));
  writeFileSync(evaluated, readFileSync(after));
  assert.equal(verifyInstall({ before, after, evaluated, allowedScope: ["Rules"] }).ok, false);
});
