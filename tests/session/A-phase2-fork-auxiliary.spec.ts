import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, writeFile, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { nodeProjectSessionForkPort } from "../../src/session/fork/NodeProjectSessionForkPort.js";
import type { ProjectSessionForkInput } from "../../src/session/fork/ProjectSessionForkPort.js";

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "a-fork-aux-"));
  const chat = getPilotProjectChatDir(root, root);
  const source = join(chat, "source"), target = join(chat, "target");
  const input: ProjectSessionForkInput = { projectRoot: root, pilotHome: root, sourceSessionId: "source", targetSessionId: "target",
    entries: [{ type: "session_metadata", sessionId: "target", turnId: "fork", entryId: "entry", sequence: 1,
      createdAt: "2026-10-20T00:00:00.000Z", metadata: { title: "fork" } }] };
  await mkdir(source, { recursive: true });
  return { root, chat, source, target, input };
}

test("native fork reports copied and actually absent auxiliary scopes", async () => {
  const f = await fixture();
  try {
    await mkdir(join(f.source, "tool-results"));
    await writeFile(join(f.source, "tool-results", "result.txt"), "original payload");
    const result = await nodeProjectSessionForkPort.fork(f.input);
    assert.deepEqual(result, { auxiliary: { completeness: "complete", scopes: [
      { scope: "tool-results", status: "copied" }, { scope: "file-history", status: "absent" }, { scope: "subagents", status: "absent" },
    ] } });
    assert.equal(await readFile(join(f.target, "tool-results", "result.txt"), "utf8"), "original payload");
    assert.equal(await readFile(join(f.chat, "target.jsonl"), "utf8"), f.input.entries.map(entry => JSON.stringify(entry) + "\n").join(""));
  } finally { await rm(f.root, { recursive: true, force: true }); }
});

test("invalid child lines retain bytes and mark only auxiliary completeness incomplete", async () => {
  const f = await fixture();
  try {
    await mkdir(join(f.source, "subagents"));
    await writeFile(join(f.source, "subagents", "child.jsonl"), "invalid original line\n");
    const result = await nodeProjectSessionForkPort.fork(f.input);
    assert.equal(result?.auxiliary.completeness, "incomplete");
    assert.deepEqual(result?.auxiliary.scopes[2], { scope: "subagents", status: "copied", reason: "subagent_entry_retarget_incomplete" });
    assert.equal(await readFile(join(f.target, "subagents", "child.jsonl"), "utf8"), "invalid original line\n");
    assert.ok(await stat(join(f.chat, "target.jsonl")));
  } finally { await rm(f.root, { recursive: true, force: true }); }
});

test("auxiliary transform failure keeps the original error and source, without target publication", async () => {
  const f = await fixture();
  try {
    await mkdir(join(f.source, "subagents"));
    const original = JSON.stringify(f.input.entries[0]) + "\n";
    await writeFile(join(f.source, "subagents", "child.jsonl"), original);
    const failure = new Error("original transform failure");
    let calls = 0;
    await assert.rejects(nodeProjectSessionForkPort.fork({ ...f.input, transformAuxiliaryEntry: () => { calls++; throw failure; } }), error => error === failure);
    assert.equal(calls, 1);
    assert.equal(await readFile(join(f.source, "subagents", "child.jsonl"), "utf8"), original);
    await assert.rejects(stat(f.target), { code: "ENOENT" });
    await assert.rejects(stat(join(f.chat, "target.jsonl")), { code: "ENOENT" });
  } finally { await rm(f.root, { recursive: true, force: true }); }
});
