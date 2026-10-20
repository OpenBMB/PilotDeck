import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import type { ProjectSessionReplacementRecoveryResult } from "../../src/session/replacement/ProjectSessionReplacementPort.js";

const config = `schemaVersion: 1
agent:
  model: test/test
  maxContextTokens: 8192
  maxOutputTokens: 1024
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: test-only
      models:
        test:
          capabilities:
            supportsToolUse: true
            maxContextTokens: 8192
            maxOutputTokens: 1024
`;

function worker(root: string, mode: string) {
  const child = fork(new URL("./fixtures/E-phase1-gateway-recovery-worker.ts", import.meta.url), [root, mode], {
    execArgv: ["--import", "tsx"], stdio: ["ignore", "ignore", "pipe", "ipc"],
  });
  let stderr = "";
  let expectedKill = false;
  const exited = new Promise<void>((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => code === 0 || (expectedKill && signal === "SIGKILL")
      ? resolve() : reject(new Error(`worker ${mode}: ${code}/${signal}: ${stderr}`)));
  });
  void exited.catch(() => {});
  child.stderr?.on("data", chunk => { stderr += String(chunk); });
  type WorkerMessage = { state: string; transactionId?: string; executions?: number; message?: string;
    recovery?: ProjectSessionReplacementRecoveryResult };
  const messages: WorkerMessage[] = [];
  let waiting: ((message: WorkerMessage) => void) | undefined;
  child.on("message", message => {
    const value = message as WorkerMessage;
    if (waiting) { const resolve = waiting; waiting = undefined; resolve(value); }
    else messages.push(value);
  });
  const next = (): Promise<WorkerMessage> => messages.length ? Promise.resolve(messages.shift()!) : Promise.race([
    new Promise<WorkerMessage>(resolve => { waiting = resolve; }),
    exited.then(() => { throw new Error(`worker ${mode} exited before its next message: ${stderr}`); }),
  ]);
  return { child, exited, next, kill() { expectedKill = true; child.kill("SIGKILL"); } };
}

for (const mode of ["prepared", "accepted"] as const) for (const shutdown of ["close", "SIGKILL"] as const) {
  test(`independent Gateway startup ${mode === "prepared" ? "rolls back unaccepted" : "commits accepted"} replacement after original owner ${shutdown}`, { timeout: 20000 }, async t => {
    const root = await mkdtemp(join(tmpdir(), "pilotdeck-E-process-recovery-"));
    await writeFile(join(root, "pilotdeck.yaml"), config);
    const workers: ReturnType<typeof worker>[] = [];
    t.after(async () => {
      for (const value of workers) if (value.child.exitCode === null && value.child.signalCode === null) value.kill();
      await Promise.allSettled(workers.map(value => value.exited));
      await rm(root, { recursive: true, force: true });
    });
    const start = (value: string) => { const result = worker(root, value); workers.push(result); return result; };
    const first = start(mode);
    const prepared = await first.next();
    assert.equal(prepared.state, "prepared", JSON.stringify(prepared));
    assert.equal(prepared.executions, mode === "prepared" ? 1 : 2);
    const chatDir = getPilotProjectChatDir(root, root);
    const transcriptPath = join(chatDir, "process-recovery.jsonl");
    const journalPath = join(chatDir, `.process-recovery.${prepared.transactionId}.replace.json`);
    const backupPath = join(chatDir, `.process-recovery.${prepared.transactionId}.replace.bak`);
    const snapshot = async () => Promise.all([readFile(transcriptPath), readFile(journalPath), readFile(backupPath), readdir(chatDir).then(files => files.sort())]);
    const before = await snapshot();
    const journal = JSON.parse((before[1] as Buffer).toString());
    assert.equal(journal.owner.pid, first.child.pid);
    const observer = start("observe");
    const observed = await observer.next();
    assert.equal(observed.state, "closed");
    assert.deepEqual(observed.recovery, { committed: 0, rolledBack: 0, cleaned: 0, skipped: 1, failures: [] });
    await observer.exited;
    assert.deepEqual(await snapshot(), before);
    assert.equal((await readdir(chatDir)).some(name => name.endsWith("writer.lock")), false);
    if (shutdown === "close") {
      first.child.send("close");
      assert.equal((await first.next()).state, "closed");
    } else first.kill();
    await first.exited;
    assert.equal((await readdir(chatDir)).some(name => name.endsWith("writer.lock")), false);
    const successor = start("recover");
    const recovered = await successor.next();
    assert.equal(recovered.state, "closed", JSON.stringify(recovered));
    assert.equal(recovered.executions, 1);
    assert.deepEqual(recovered.recovery, { committed: mode === "accepted" ? 1 : 0,
      rolledBack: mode === "prepared" ? 1 : 0, cleaned: 1, skipped: 0, failures: [] });
    await successor.exited;
    const entries = (await readFile(transcriptPath, "utf8")).trim().split("\n").map(line => JSON.parse(line));
    assert.deepEqual(entries.filter(entry => entry.type === "accepted_input").map(entry => entry.turnId),
      [mode === "prepared" ? "original" : "replacement", "next"]);
    const names = await readdir(chatDir);
    assert.equal(names.some(name => name.includes(".replace.") || name.endsWith("writer.lock")), false);
    assert.equal(new Set(entries.map(entry => entry.sequence)).size, entries.length);
  });
}
