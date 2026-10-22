import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtemp, mkdir, writeFile, rm, access, realpath } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PassThrough, Writable } from "node:stream";
import test, { type TestContext } from "node:test";
import { runAcpCli } from "../../src/cli/pilotdeck-acp.js";

const entry = fileURLToPath(new URL("../../src/cli/pilotdeck-acp.ts", import.meta.url));
const loader = import.meta.resolve("tsx");
function gate() {
  let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve };
}
const tick = () => new Promise<void>(resolve => setImmediate(resolve));
async function directory(t: TestContext) {
  const path = await realpath(await mkdtemp(join(tmpdir(), "E-acp-cli-")));
  t.after(() => rm(path, { recursive: true, force: true })); return path;
}
async function fixture(t: TestContext, options: { holdPrepare?: boolean; holdRoot?: boolean; disposeError?: Error; output?: Writable } = {}) {
  const rootPath = await directory(t); const input = new PassThrough(); const output = options.output ?? new PassThrough();
  const signals = new EventEmitter(); const prepared = gate(); const release = gate(); const disposing = gate(); const finish = gate();
  const boot = gate(); const bootRelease = gate();
  const messages: any[] = []; let text = ""; let changed = gate();
  if (!options.output) output.on("data", chunk => {
    text += String(chunk);
    while (text.includes("\n")) {
      const index = text.indexOf("\n"); messages.push(JSON.parse(text.slice(0, index))); text = text.slice(index + 1);
      changed.resolve(); changed = gate();
    }
  });
  let roots = 0; let gatewayDisposals = 0; let closes = 0; let submits = 0; let received: unknown;
  const gateway = {
    async newSession() { return { sessionKey: "s" }; }, async closeSession() { closes++; },
    async *submitTurn() { submits++; throw new Error("No generation expected"); },
    async dispose() { gatewayDisposals++; },
  };
  const root = { gateway, async prepareAcpSession(value: any) {
    received = value; prepared.resolve(); if (options.holdPrepare) await release.promise; return { sessionKey: value.sessionKey };
  }, async dispose() { roots++; disposing.resolve(); await finish.promise; if (options.disposeError) throw options.disposeError; } };
  const running = runAcpCli({ cwd: rootPath, input, output, signals, async createRoot(value) {
    assert.equal(value.projectRoot, rootPath); assert.equal(value.fallbackProjectRoot, rootPath);
    assert.equal(value.interactionProfile, "interactive");
    boot.resolve(); if (options.holdRoot) await bootRelease.promise;
    // The fixture implements only the Gateway methods exercised by this connection.
    return root as unknown as Awaited<ReturnType<NonNullable<NonNullable<Parameters<typeof runAcpCli>[0]>["createRoot"]>>>;
  } });
  void running.catch(() => {});
  const send = (value: unknown) => input.write(`${JSON.stringify(value)}\n`);
  const wait = async (id: string | number) => {
    for (;;) { const found = messages.find(item => item.id === id); if (found) return found;
      await Promise.race([changed.promise, running.then(() => { throw new Error("CLI stopped before response"); })]); }
  };
  const initialize = async () => { send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: 1 } }); await wait(1); };
  t.after(async () => { bootRelease.resolve(); release.resolve(); finish.resolve(); input.end(); await running.catch(() => {}); });
  return { input, output, signals, prepared, release, disposing, finish, boot, bootRelease, running, send, wait, initialize,
    counts: () => ({ roots, gatewayDisposals, closes, submits }), received: () => received, rootPath };
}

test("library import leaves console and process listeners unchanged and produces no output", async () => {
  const source = `const before=globalThis.console; const n=process.listenerCount('SIGTERM'); await import(${JSON.stringify(new URL("../../src/cli/pilotdeck-acp.ts", import.meta.url).href)}); if(before!==globalThis.console||n!==process.listenerCount('SIGTERM')) throw Error('import side effect');`;
  const env = { ...process.env }; delete env.NODE_OPTIONS;
  const child = spawn(process.execPath, ["--import", loader, "--input-type=module", "-e", source], { env });
  const exited = new Promise<number | null>((resolve, reject) => { child.once("error", reject); child.once("exit", resolve); });
  let stdout = ""; let stderr = ""; child.stdout.on("data", chunk => { stdout += chunk; }); child.stderr.on("data", chunk => { stderr += chunk; });
  assert.equal(await exited, 0); assert.equal(stdout, ""); assert.equal(stderr, "");
});

test("EOF waits preparation and root disposal exactly once; fixed root reaches the original prepare closure", async t => {
  const f = await fixture(t, { holdPrepare: true }); await f.initialize();
  f.send({ jsonrpc: "2.0", id: 2, method: "session/new", params: { cwd: f.rootPath, mcpServers: [] } }); await f.prepared.promise;
  f.input.end(); await tick(); assert.equal(f.counts().roots, 0);
  f.release.resolve(); await f.disposing.promise;
  assert.equal(f.counts().closes, 1); assert.equal(f.counts().roots, 1);
  let done = false; void f.running.then(() => { done = true; }); await tick(); assert.equal(done, false);
  f.finish.resolve(); await f.running; assert.equal(done, true);
  assert.deepEqual(f.counts(), { roots: 1, gatewayDisposals: 0, closes: 1, submits: 0 });
  assert.equal((f.received() as any).projectKey, f.rootPath);
  assert.equal(f.signals.listenerCount("SIGTERM"), 0);
});

test("signals share connection cleanup and root errors remain visible after exact-once disposal", async t => {
  const failure = new Error("root cleanup failed"); const f = await fixture(t, { disposeError: failure }); await f.initialize();
  f.signals.emit("SIGTERM"); f.signals.emit("SIGINT"); await f.disposing.promise;
  assert.equal(f.counts().roots, 1); f.finish.resolve(); await assert.rejects(f.running, result => result === failure);
  assert.equal(f.signals.listenerCount("SIGINT"), 0); assert.equal(f.counts().gatewayDisposals, 0);
});

test("output callback failure reaches CLI completion and retains an independent root cleanup failure", async t => {
  for (const disposeError of [undefined, new Error("independent root failure")]) {
    const failed = new Error("stdout broken"); const output = new Writable({ write(_chunk, _encoding, callback) { callback(failed); } });
    const f = await fixture(t, { output, disposeError }); f.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: 1 } });
    await f.disposing.promise; assert.equal(f.counts().roots, 1); f.finish.resolve();
    await assert.rejects(f.running, (cause: any) => {
      if (disposeError) { assert.equal(cause.errors.length, 2); assert.equal(cause.errors[0].code, "result_unknown"); assert.equal(cause.errors[1], disposeError); }
      else assert.equal(cause.code, "result_unknown");
      return true;
    });
    await tick();
  }
});

test("invalid startup arguments fail before root acquisition", async t => {
  const rootPath = await directory(t); let acquired = 0;
  await assert.rejects(runAcpCli({ cwd: rootPath, argv: ["--unknown"], createRoot() { acquired++; throw new Error("must not run"); } }), /Usage/);
  await assert.rejects(runAcpCli({ cwd: rootPath, argv: ["--project-root", "missing"], createRoot() { acquired++; throw new Error("must not run"); } }));
  assert.equal(acquired, 0);
});

test("signal during root acquisition waits for its owner and stops before any queued request is admitted", async t => {
  const f = await fixture(t, { holdRoot: true }); await f.boot.promise;
  f.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: 1 } });
  f.signals.emit("SIGINT"); assert.equal(f.counts().roots, 0); f.bootRelease.resolve();
  await f.disposing.promise; assert.equal(f.counts().submits, 0); f.finish.resolve();
  await assert.rejects(f.running, /SIGINT/); assert.equal(f.counts().roots, 1);
});

test("wiring failure after root acquisition disposes the captured root exactly once", async t => {
  const rootPath = await directory(t); const failure = new Error("gateway acquisition failed"); let disposals = 0;
  const root = { get gateway(): never { throw failure; }, async prepareAcpSession() { throw new Error("unreachable"); },
    async dispose() { disposals++; } };
  await assert.rejects(runAcpCli({ cwd: rootPath, input: new PassThrough(), output: new PassThrough(), createRoot: () => root }),
    result => result === failure);
  assert.equal(disposals, 1);
});

async function realChild(t: TestContext) {
  const root = await directory(t); const home = join(root, "home"); const bundled = join(root, "bundled");
  const skill = "---\nname: acp-migration\ndescription: local fixture\n---\n\nlocal fixture\n";
  for (const dir of [join(bundled, "acp-migration"), join(home, "skills", "acp-migration")]) {
    await mkdir(dir, { recursive: true }); await writeFile(join(dir, "SKILL.md"), skill);
  }
  const registration = join(home, "projects", "acp-fixture");
  await mkdir(registration, { recursive: true }); await writeFile(join(registration, ".cwd"), root);
  let requests = 0; const server = createServer((_request, response) => { requests++; response.writeHead(500).end(); });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) => server.close(cause => cause ? reject(cause) : resolve())));
  const address = server.address(); assert.ok(address && typeof address !== "string");
  await writeFile(join(home, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: local/test, maxContextTokens: 8192, maxOutputTokens: 1024 }
extension: { builtinPluginsEnabled: { funasr: false } }
telemetry: { enabled: false }
model:
  providers:
    local:
      protocol: openai
      url: http://127.0.0.1:${address.port}
      apiKey: local-only
      models:
        test:
          capabilities: { supportsToolUse: true, maxContextTokens: 8192, maxOutputTokens: 1024 }
`);
  const env = { PATH: process.env.PATH, HOME: root, PILOT_HOME: home, PILOTDECK_BUNDLED_SKILLS_DIR: bundled };
  const child = spawn(process.execPath, ["--import", loader, entry], { cwd: root, env });
  const exited = new Promise<{ code: number | null; signal: string | null }>((resolve, reject) => {
    child.once("error", reject); child.once("exit", (code, signal) => resolve({ code, signal }));
  });
  let stdout = ""; let stderr = ""; let fragment = ""; let changed = gate(); const messages: any[] = []; const invalid: string[] = [];
  child.stdout.on("data", chunk => {
    stdout += chunk; fragment += chunk;
    while (fragment.includes("\n")) {
      const index = fragment.indexOf("\n"); const line = fragment.slice(0, index); fragment = fragment.slice(index + 1);
      try { messages.push(JSON.parse(line)); } catch { invalid.push(line); }
      changed.resolve(); changed = gate();
    }
  });
  child.stderr.on("data", chunk => { stderr += chunk; });
  t.after(async () => { if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL"); await exited; });
  const send = (value: unknown) => child.stdin.write(`${JSON.stringify(value)}\n`);
  const wait = async (id: string | number) => {
    for (;;) {
      const found = messages.find(item => item.id === id); if (found) return found;
      await Promise.race([changed.promise, exited.then(result => { throw new Error(`CLI exited ${JSON.stringify(result)}: ${stderr}`); })]);
    }
  };
  return { child, exited, send, wait, root, home, messages, counts: () => requests,
    inspect: () => ({ stdout, stderr, fragment, invalid }) };
}

test("default subprocess initialize/new rejects generation input and client root expansion, then exits on EOF", async t => {
  const f = await realChild(t);
  f.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: 1 } });
  assert.equal((await f.wait(1)).result.protocolVersion, 1);
  f.send({ jsonrpc: "2.0", id: 2, method: "session/new", params: { cwd: f.root, mcpServers: [] } });
  const created = await f.wait(2); assert.ok(created.result, `${JSON.stringify(created)}\n${f.inspect().stderr}`);
  const sessionId = created.result.sessionId; assert.equal(typeof sessionId, "string");
  f.send({ jsonrpc: "2.0", id: 3, method: "session/prompt", params: { sessionId, prompt: [{ type: "image", data: "bad", mimeType: "image/png" }] } });
  assert.equal((await f.wait(3)).error.code, -32602);
  f.send({ jsonrpc: "2.0", id: 4, method: "session/new", params: { cwd: "/", mcpServers: [] } });
  assert.ok((await f.wait(4)).error);
  f.child.stdin.end(); assert.deepEqual(await f.exited, { code: 0, signal: null });
  const result = f.inspect(); assert.deepEqual(result.invalid, []); assert.equal(result.fragment, "");
  assert.ok(f.messages.every(item => item.jsonrpc === "2.0")); assert.equal(f.counts(), 0);
  assert.match(result.stderr, /Activated bundled skills directly/);
  await access(join(f.home, "skill-backups", "legacy-bundled-v1", "acp-migration", "SKILL.md"));
});

test("default subprocess parse errors stay protocol-only and SIGTERM exits after cleanup", async t => {
  const f = await realChild(t);
  f.child.stdin.write("{bad}\n"); f.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: 1 } });
  await f.wait(1); assert.equal(f.messages.find(item => item.id === null).error.code, -32700);
  f.child.kill("SIGTERM"); assert.deepEqual(await f.exited, { code: 1, signal: null });
  assert.deepEqual(f.inspect().invalid, []); assert.match(f.inspect().stderr, /acp.cli.failed/); assert.equal(f.counts(), 0);
});

test("default subprocess broken stdout exits with failure without abandoning root cleanup", async t => {
  const f = await realChild(t);
  f.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: 1 } }); await f.wait(1);
  f.child.stdout.destroy();
  f.send({ jsonrpc: "2.0", id: 2, method: "unknown", params: {} });
  assert.deepEqual(await f.exited, { code: 1, signal: null });
  assert.match(f.inspect().stderr, /result_unknown/); assert.equal(f.counts(), 0);
});
