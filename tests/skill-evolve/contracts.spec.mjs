import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import test from "node:test";
import { verifyInstall } from "../../skills/skill-evolve/scripts/verify-install.mjs";
import { validateSegmentsFile } from "../../skills/skill-evolve/scripts/validate-segments.mjs";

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
    "segment-sessions",
    "select-sessions",
  ]);
  assert.equal(subskills.every((path) => existsSync(path)), true);
  const main = readFileSync(orchestrator, "utf8");
  assert.match(main, /^description:\s*Make sure to use this skill FIRST/m);
  assert.match(main, /Do not use for writing a brand-new skill from scratch/i);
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
  for (const artifact of ["candidates.md", "segments.json", "segments.md", "subtask-types.md", "stages.md", "evidence", "student-profile.md", "decision.md", "eval-report.md", "install-report.md"]) {
    assert.match(main, new RegExp(artifact.replace(".", "\\.")));
  }
});

test("mock-eval enforces two-phase catalog recall/precision, real-entry replay, cross-sibling orthogonality, no N/A exemptions, and natural-first sandbox adherence", () => {
  const mockEval = readFileSync(join(root, "subskills", "mock-eval", "SKILL.md"), "utf8");
  assert.match(mockEval, /Phase A/);
  assert.match(mockEval, /Real-Entry Replay/);
  assert.match(mockEval, /Cross-Sibling Orthogonality/);
  assert.match(mockEval, /No `N\/A` exemptions/i);
  assert.match(mockEval, /Negative Exclusion/);
  assert.match(mockEval, /Phase B/);
  assert.match(mockEval, /Natural-First/);
  assert.match(mockEval, /Tool-Competing Trigger Probe/i);
  assert.match(mockEval, /generalize the missed queries into broader/i);
  assert.match(mockEval, /Mock-Eval Contract Fixtures/i);
  assert.match(mockEval, /references\//);
  assert.match(mockEval, /Frozen Oracle Integrity/);
  assert.match(mockEval, /Environment Probe/i);
  assert.match(mockEval, /Paired Same-Case Acceptance Gate/);
  assert.match(mockEval, /issues\.md/);
  assert.match(mockEval, /at most 1 targeted revision/i);
  assert.match(mockEval, /REVISE_TRIGGER/);
  assert.match(mockEval, /REVISE_BODY/);
  assert.match(mockEval, /Zero-Edit Paralysis/i);
});

test("attribute-decision and top-level SKILL enforce anti-over-generalization, strong orthogonality, and action-oriented gates", () => {
  const main = readFileSync(orchestrator, "utf8");
  const decision = readFileSync(join(root, "subskills", "attribute-decision", "SKILL.md"), "utf8");
  assert.match(main, /Anti-Over-Generalization/);
  assert.match(main, /strongly orthogonal/i);
  assert.match(main, /Cross-Sibling Orthogonality/);
  assert.match(main, /Real-Entry Replay/);
  assert.match(main, /Action-Oriented Skill Rule/);
  assert.match(decision, /Anti-Over-Generalization Gate/);
  assert.match(decision, /Strong Orthogonality Rule/);
});

test("segment-sessions enforces D7 100% chunk reading, setup folding, and SubtaskType registry before attribution", () => {
  const segment = readFileSync(join(root, "subskills", "segment-sessions", "SKILL.md"), "utf8");
  const extract = readFileSync(join(root, "subskills", "extract-stages-evidence", "SKILL.md"), "utf8");
  assert.match(segment, /chunk 1\/N/i);
  assert.match(segment, /segments\.json/);
  assert.match(segment, /VALIDATE_SEGMENTS/);
  assert.match(segment, /Setup \/ Discovery Folding Rule/);
  assert.match(extract, /segments\.json/);
  assert.match(extract, /subtask-types\.md/);
  assert.match(extract, /Subsystem-Level Granularity/i);
  assert.match(extract, /failing_step/);
  assert.match(extract, /Abstraction Floor/i);
  assert.match(extract, /Domain-Mechanism/i);
  assert.match(extract, /Mock-Eval & External-Protocol Contract Fixtures/i);
  assert.doesNotMatch(extract, /at most \$K=5\$/);
  assert.match(extract, /De-Pollution ≠ De-Domain/);
});

test("validate-segments enforces exact D7 turn coverage, zero gaps/overlaps, and complete chunks", () => {
  const dir = mkdtempSync(join(tmpdir(), "skill-evolve-seg-"));
  const validPath = join(dir, "valid.json");
  writeFileSync(validPath, JSON.stringify({
    sessions: [{
      session_id: "s1",
      total_turns: 10,
      chunks_read: 2,
      total_chunks: 2,
      segments: [
        { start: 1, end: 4, label: "cap-a", description: "Entry A -> Goal A", success: true },
        { start: 5, end: 10, label: "cap-b", description: "Entry B -> Goal B", success: false },
      ],
    }],
  }));
  assert.equal(validateSegmentsFile(validPath).ok, true);

  const gapPath = join(dir, "gap.json");
  writeFileSync(gapPath, JSON.stringify({
    sessions: [{
      session_id: "s1",
      total_turns: 10,
      chunks_read: 2,
      total_chunks: 2,
      segments: [
        { start: 1, end: 4, label: "cap-a", description: "Entry A", success: true },
        { start: 6, end: 10, label: "cap-b", description: "Entry B", success: false },
      ],
    }],
  }));
  assert.equal(validateSegmentsFile(gapPath).ok, false);

  const incompletePath = join(dir, "incomplete.json");
  writeFileSync(incompletePath, JSON.stringify({
    sessions: [{
      session_id: "s1",
      total_turns: 4,
      chunks_read: 1,
      total_chunks: 2,
      segments: [{ start: 1, end: 4, label: "cap-a", description: "Entry A", success: true }],
    }],
  }));
  assert.equal(validateSegmentsFile(incompletePath).ok, false);
});

test("draft-evolve enforces prefix-grounded triggers, description completeness, environment-first grounding, EIT/bounded patches, and routing cases", () => {
  const draft = readFileSync(join(root, "subskills", "draft-evolve", "SKILL.md"), "utf8");
  assert.match(draft, /Pushy Imperative Intent-First/i);
  assert.match(draft, /Session-Language Alignment/i);
  assert.match(draft, /undertrigger/i);
  assert.match(draft, /All "When to Use" Goes in `description`/i);
  assert.match(draft, /near-miss/i);
  assert.match(draft, /Portable Main `SKILL\.md` \+ `references\/` Protocol & Pattern Separation/i);
  assert.match(draft, /references\//);
  assert.match(draft, /Environment-First Grounding/i);
  assert.match(draft, /Workspace-Relative/i);
  assert.match(draft, /Mandatory Final Edit-and-Verify Step/i);
  assert.match(draft, /Anti-Paralysis/i);
  assert.match(draft, /Evolving Issue Tracker/i);
  assert.match(draft, /Bounded Patch/i);
  assert.match(draft, /Fixture Size Cap/i);
  assert.match(draft, /failure_feedback/);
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

test("sessions reader automatically excludes current and historical skill-evolve self-evolution runs", () => {
  const home = mkdtempSync(join(tmpdir(), "skill-evolve-self-filter-"));
  const project = join(home, "projects", "demo");
  mkdirSync(join(project, "chats"), { recursive: true });
  writeFileSync(join(project, ".cwd"), "/tmp/demo-project\n");

  const writeSession = (name, rows) => {
    writeFileSync(join(project, "chats", `${name}.jsonl`), `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`);
  };

  writeSession("normal-task", [
    { type: "accepted_input", sequence: 1, turnId: "t1", messages: [{ role: "user", content: [{ type: "text", text: "Fix build error in compaction plugin" }] }] },
  ]);
  writeSession("self-slash", [
    { type: "accepted_input", sequence: 1, turnId: "t1", messages: [{ role: "user", content: [{ type: "text", text: "/skill-evolve analyze recent chats" }] }] },
  ]);
  writeSession("self-natural-read", [
    { type: "accepted_input", sequence: 1, turnId: "t1", messages: [{ role: "user", content: [{ type: "text", text: "从历史对话沉淀 skill" }] }] },
    { type: "assistant_message", sequence: 2, turnId: "t1", message: { role: "assistant", content: [{ type: "tool_call", name: "read_skill", input: { skillName: "skill-evolve" } }] } },
  ]);
  writeSession("self-run-md", [
    { type: "accepted_input", sequence: 1, turnId: "t1", messages: [{ role: "user", content: [{ type: "text", text: "Continue evolution" }] }] },
    { type: "assistant_message", sequence: 2, turnId: "t1", message: { role: "assistant", content: [{ type: "tool_use", name: "write_file", input: { path: ".pilotdeck/skill-evolve/20261221-173945/run.md" } }] } },
  ]);

  const script = join(root, "scripts", "sessions.mjs");
  const filtered = spawnSync(process.execPath, [script, "list", "--source", "pilotdeck", "--all"], {
    env: { ...process.env, PILOT_HOME: home },
    encoding: "utf8",
  });
  assert.equal(filtered.status, 0);
  assert.match(filtered.stdout, /normal-task/);
  assert.doesNotMatch(filtered.stdout, /self-slash/);
  assert.doesNotMatch(filtered.stdout, /self-natural-read/);
  assert.doesNotMatch(filtered.stdout, /self-run-md/);

  const included = spawnSync(process.execPath, [script, "list", "--source", "pilotdeck", "--all", "--include-self-evolve"], {
    env: { ...process.env, PILOT_HOME: home },
    encoding: "utf8",
  });
  assert.equal(included.status, 0);
  assert.match(included.stdout, /self-slash/);
  assert.match(included.stdout, /self-natural-read/);
  assert.match(included.stdout, /self-run-md/);
});

test("sessions reader unifies PILOT_HOME + workspace .pilotdeck roots and resolves colon-scoped session keys", () => {
  const tmp = mkdtempSync(join(tmpdir(), "skill-evolve-scoped-"));
  const home = join(tmp, "pilot-home");
  const ws = join(tmp, "workspace");
  const projDir = join(home, "projects", "-Users-a1-Desktop-claw-openbmb-PilotDeck", "chats");
  const wsProjDir = join(ws, ".pilotdeck", "projects", "local-proj", "chats");
  mkdirSync(projDir, { recursive: true });
  mkdirSync(wsProjDir, { recursive: true });
  writeFileSync(join(home, "projects", "-Users-a1-Desktop-claw-openbmb-PilotDeck", ".cwd"), "/Users/a1/Desktop/claw/openbmb/PilotDeck\n");
  writeFileSync(join(ws, ".pilotdeck", "projects", "local-proj", ".cwd"), ws + "\n");

  const sessionFile = join(projDir, "s_ab3f3414-fecf-4d82-b58f-8e58c44b4005.jsonl");
  writeFileSync(sessionFile, JSON.stringify({
    type: "accepted_input",
    sequence: 1,
    turnId: "t1",
    messages: [{ role: "user", content: [{ type: "text", text: "Fix scoped session lookup" }] }],
  }) + "\n");

  const wsSessionFile = join(wsProjDir, "s_local-only-1234.jsonl");
  writeFileSync(wsSessionFile, JSON.stringify({
    type: "accepted_input",
    sequence: 1,
    turnId: "t1",
    messages: [{ role: "user", content: [{ type: "text", text: "Workspace local transcript" }] }],
  }) + "\n");

  const script = join(root, "scripts", "sessions.mjs");
  const scopedKey = "compat-live-20261221:project=-Users-a1-Desktop-claw-openbmb-PilotDeck:s_ab3f3414-fecf-4d82-b58f-8e58c44b4005";
  const readScoped = spawnSync(process.execPath, [script, "read", scopedKey, "--source", "auto", "--chunk-size", "25", "--chunk", "1"], {
    cwd: ws,
    env: { ...process.env, PILOT_HOME: home },
    encoding: "utf8",
  });
  assert.equal(readScoped.status, 0);
  assert.match(readScoped.stdout, /Fix scoped session lookup/);

  const listUnified = spawnSync(process.execPath, [script, "list", "--source", "pilotdeck", "--all"], {
    cwd: ws,
    env: { ...process.env, PILOT_HOME: home },
    encoding: "utf8",
  });
  assert.equal(listUnified.status, 0);
  assert.match(listUnified.stdout, /s_ab3f3414-fecf-4d82-b58f-8e58c44b4005/);
  assert.match(listUnified.stdout, /s_local-only-1234/);

  const readLocal = spawnSync(process.execPath, [script, "read", "s_local-only-1234", "--source", "auto"], {
    cwd: ws,
    env: { ...process.env, PILOT_HOME: home },
    encoding: "utf8",
  });
  assert.equal(readLocal.status, 0);
  assert.match(readLocal.stdout, /Workspace local transcript/);
});

test("sessions reader parses codex rollout messages, forked filenames, and user-turn chunking", () => {
  const rootDir = mkdtempSync(join(tmpdir(), "skill-evolve-codex-"));
  const file = join(rootDir, "rollout-2026-11-23-codex-1.jsonl");
  const forkFile = join(rootDir, "rollout-2026-11-24-codex-1_fork-2.jsonl");
  const rows = [
    { type: "session_meta", payload: { session_id: "codex-1", cwd: "/tmp/mint-packages" } },
    { type: "event_msg", payload: { type: "user_message", message: "Please inspect Mint instructions" } },
    { type: "response_item", payload: { item: { type: "function_call", name: "read_file", arguments: "{\"path\":\"README.md\"}" } } },
    { type: "response_item", payload: { item: { type: "function_call_output", output: "README contents" } } },
    { type: "response_item", payload: { item: { type: "message", role: "assistant", content: [{ text: "I inspected the project." }] } } },
    { type: "event_msg", payload: { type: "user_message", message: "Now check tests" } },
    { type: "response_item", payload: { item: { type: "message", role: "assistant", content: [{ text: "Tests passed." }] } } },
  ];
  writeFileSync(file, `${rows.map((row) => JSON.stringify(row)).join("\n")}\n{"partial":`);
  writeFileSync(forkFile, `${rows.slice(0, 2).map((row) => JSON.stringify(row)).join("\n")}\n`);
  const script = join(root, "scripts", "sessions.mjs");
  const list = spawnSync(process.execPath, [script, "list", "--source", "codex", "--query", "Mint", "--limit", "30"], {
    env: { ...process.env, CODEX_SESSIONS_ROOT: rootDir },
    encoding: "utf8",
  });
  assert.equal(list.status, 0);
  assert.match(list.stdout, /codex \| codex-1 \|/);
  assert.match(list.stdout, /codex \| codex-1_fork-2 \|/);
  const read = spawnSync(process.execPath, [script, "read", "codex-1", "--source", "codex", "--tool-chars", "20"], {
    env: { ...process.env, CODEX_SESSIONS_ROOT: rootDir },
    encoding: "utf8",
  });
  assert.equal(read.status, 0);
  assert.match(read.stdout, /source: codex/);
  assert.match(read.stdout, /turns: 2/);
  assert.match(read.stdout, /Mint instructions/);
  assert.match(read.stdout, /\[tool_call\] read_file/);
  assert.match(read.stdout, /\[tool_result\] README contents/);

  const slice = spawnSync(process.execPath, [script, "read", "codex-1", "--source", "codex", "--turns", "1-1"], {
    env: { ...process.env, CODEX_SESSIONS_ROOT: rootDir },
    encoding: "utf8",
  });
  assert.equal(slice.status, 0);
  assert.match(slice.stdout, /showing_turns: 1-1/);
  assert.match(slice.stdout, /## Turn 1/);
  assert.doesNotMatch(slice.stdout, /## Turn 2/);

  const chunked = spawnSync(process.execPath, [script, "read", "codex-1", "--source", "codex", "--chunk-size", "1", "--chunk", "2"], {
    env: { ...process.env, CODEX_SESSIONS_ROOT: rootDir },
    encoding: "utf8",
  });
  assert.equal(chunked.status, 0);
  assert.match(chunked.stdout, /chunk: 2\/2/);
  assert.match(chunked.stdout, /## Turn 2/);
  assert.match(chunked.stdout, /Now check tests/);
  assert.doesNotMatch(chunked.stdout, /## Turn 1/);
});

test("verify-install enforces evaluated bytes, single-line frontmatter, and allowed heading scope", () => {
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
  assert.equal(verifyInstall({ before, after, evaluated, allowedScope: ["## Rules"] }).ok, true);
  assert.equal(verifyInstall({ after, evaluated }).ok, true);
  const typoDir = join(dir, ".pilotdesk", "skills", "demo");
  mkdirSync(typoDir, { recursive: true });
  const typoFile = join(typoDir, "SKILL.md");
  writeFileSync(typoFile, changed);
  assert.equal(verifyInstall({ after: typoFile, evaluated }).ok, false);
  const nestedV1Dir = join(dir, ".pilotdeck", "skills", "demo", "v1");
  mkdirSync(nestedV1Dir, { recursive: true });
  const nestedV1File = join(nestedV1Dir, "SKILL.md");
  writeFileSync(nestedV1File, changed);
  assert.equal(verifyInstall({ after: nestedV1File, evaluated }).ok, false);
  const wrongSlugDir = join(dir, ".pilotdeck", "skills", "other-slug");
  mkdirSync(wrongSlugDir, { recursive: true });
  const wrongSlugFile = join(wrongSlugDir, "SKILL.md");
  writeFileSync(wrongSlugFile, changed);
  assert.equal(verifyInstall({ after: wrongSlugFile, evaluated }).ok, false);
  const validInstalledDir = join(dir, ".pilotdeck", "skills", "demo");
  mkdirSync(validInstalledDir, { recursive: true });
  const validInstalledFile = join(validInstalledDir, "SKILL.md");
  writeFileSync(validInstalledFile, changed);
  assert.equal(verifyInstall({ after: validInstalledFile, evaluated }).ok, true);
  const danglingRefSkill = `${changed}\nSee \`references/protocol.js\` for contract details.\n`;
  writeFileSync(validInstalledFile, danglingRefSkill);
  writeFileSync(evaluated, danglingRefSkill);
  assert.equal(verifyInstall({ after: validInstalledFile, evaluated }).ok, false);
  mkdirSync(join(validInstalledDir, "references"), { recursive: true });
  writeFileSync(join(validInstalledDir, "references", "protocol.js"), "export const ok = true;\n");
  assert.equal(verifyInstall({ after: validInstalledFile, evaluated }).ok, true);
  assert.equal(verifyInstall({ after: validInstalledFile, evaluated, segments: join(dir, "missing-segments.json") }).ok, false);
  const badSegments = join(dir, "bad-segments.json");
  writeFileSync(badSegments, JSON.stringify({ sessions: [{ session_id: "s1", total_turns: 4, chunks_read: 1, total_chunks: 2, segments: [{ start: 1, end: 4, label: "a", description: "d", success: true }] }] }));
  assert.equal(verifyInstall({ after: validInstalledFile, evaluated, segments: badSegments }).ok, false);
  const goodSegments = join(dir, "good-segments.json");
  writeFileSync(goodSegments, JSON.stringify({ sessions: [{ session_id: "s1", total_turns: 4, chunks_read: 2, total_chunks: 2, segments: [{ start: 1, end: 4, label: "a", description: "d", success: true }] }] }));
  assert.equal(verifyInstall({ after: validInstalledFile, evaluated, segments: goodSegments }).ok, true);
  writeFileSync(evaluated, changed);
  const absPathSkill = `${changed}\nRun \`rg foo /Users/a1/project\`\n`;
  writeFileSync(after, absPathSkill);
  writeFileSync(evaluated, absPathSkill);
  assert.equal(verifyInstall({ after, evaluated }).ok, false);
  const hashSkill = `${changed}\nCheck against TS d141e1dd baseline\n`;
  writeFileSync(after, hashSkill);
  writeFileSync(evaluated, hashSkill);
  assert.equal(verifyInstall({ after, evaluated }).ok, false);
  writeFileSync(after, "## Rules\nno frontmatter\n");
  writeFileSync(evaluated, "## Rules\nno frontmatter\n");
  assert.equal(verifyInstall({ after, evaluated }).ok, false);
  const multiline = "---\nname: demo\ndescription: >\n  wrapped\n---\n\n## Rules\nchanged\n";
  writeFileSync(after, multiline);
  writeFileSync(evaluated, multiline);
  assert.equal(verifyInstall({ after, evaluated }).ok, false);
  writeFileSync(after, changed.replace("description: Demo", "description: Changed"));
  writeFileSync(evaluated, changed);
  assert.equal(verifyInstall({ before, after, evaluated, allowedScope: ["Rules"] }).ok, false);
  writeFileSync(after, changed.replace("description: Demo", "description: Demo").replace("## Other\nsame", "## New\nnew"));
  writeFileSync(evaluated, readFileSync(after));
  assert.equal(verifyInstall({ before, after, evaluated, allowedScope: ["Rules"] }).ok, false);
});
