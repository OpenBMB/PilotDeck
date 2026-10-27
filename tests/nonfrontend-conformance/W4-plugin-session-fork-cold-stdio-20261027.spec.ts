import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createAgentSessionWithStorage } from "../../src/agent/session/createAgentSession.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { resumeAgentSession } from "../../src/session/resume/resumeAgentSession.js";
import { forkWebSession } from "../../src/web/server/forkSession.js";
import { createAgentLoopDeploymentFactory, resolveAgentLoopDeploymentProfile } from "../../src/agent/modules/transport/AgentLoopDeploymentProfile.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";

const pluginId = "w4.snapshot-once";

function config(cwd: string) {
  return {
    provider: "fixture",
    model: "fixture",
    cwd,
    permissionMode: "default" as const,
    permissionContext: createDefaultPermissionContext({ cwd, canPrompt: false }),
    agentLoop: { preset: "minimal" as const, plugins: [{ id: pluginId }] },
  };
}

function dependencies(counters: { prepares: number; sends: number }) {
  return {
    router: {} as never,
    tools: { registry: Object.assign(new ToolRegistry(), { list: () => [] }) },
    ports: {
      model: {
        async prepare({ request }: { request: unknown }) {
          counters.prepares++;
          return { request, provider: "fixture", model: "fixture" };
        },
        async *stream() {
          counters.sends++;
          yield { type: "text_delta" as const, text: "controlled answer" };
          yield { type: "message_end" as const, finishReason: "stop" as const };
        },
      },
      tools: { list: () => [], executeAll: async () => [] },
    },
  };
}

function deployment(root: string) {
  const env = { ...process.env, PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: "1" };
  for (const key of ["PILOTDECK_AGENT_LOOP_FACTORY", "PILOTDECK_AGENT_LOOP_SIDECAR_PATH", "PILOTDECK_AGENT_LOOP_SIDECAR_COMMAND", "PILOTDECK_AGENT_LOOP_TRANSPORT"]) {
    delete env[key];
  }
  return createAgentLoopDeploymentFactory(resolveAgentLoopDeploymentProfile({ cwd: root, env }));
}

async function installPlugin(root: string) {
  const pluginRoot = join(root, ".pilotdeck", "plugins", pluginId);
  await mkdir(pluginRoot, { recursive: true });
  await writeFile(join(pluginRoot, "plugin.json"), JSON.stringify({
    name: pluginId,
    version: "1.0.0",
    agentLoop: { apiVersion: 2, entry: "index.mjs" },
  }));
  await writeFile(join(pluginRoot, "index.mjs"), `
export default {
  id: ${JSON.stringify(pluginId)},
  apiVersion: 2,
  create({ state }) {
    let count = state?.value ?? 0;
    return {
      hooks: { beforeRequest() {
        count += 1;
        return { effects: [{ type: "commitMessage", message: { role: "user", content: [{ type: "text", text: "plugin-apply:" + count }] } }] };
      } },
      snapshot() { return { version: 1, value: count }; },
    };
  },
};\n`);
}

async function coldWorker() {
  const root = process.env.W4_PLUGIN_ROOT!;
  const sessionId = process.env.W4_PLUGIN_SESSION_ID!;
  const expected = Number(process.env.W4_PLUGIN_EXPECTED);
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  await storage.restore();
  const before = (await storage.persistence.load()).entries;
  const counters = { prepares: 0, sends: 0 };
  const resumed = await resumeAgentSession({ sessionId, storage, config: config(root), dependencies: dependencies(counters),
    agentLoopFactory: deployment(root), collectFileArtifacts: false });
  try {
    assert.deepEqual((await storage.persistence.load()).entries, before, "cold recovery must not append");
    assert.equal(counters.prepares, 0);
    assert.equal(counters.sends, 0);
    for await (const event of resumed.session.submit({ type: "text", text: "explicit continuation" }, { turnId: `continued-${expected}` })) {
      if (event.type === "turn_completed") assert.equal(event.result.type, "success");
    }
    assert.equal(counters.prepares, 1);
    assert.equal(counters.sends, 1);
    const after = (await storage.persistence.load()).entries;
    assert.equal(after.filter(entry => entry.type === "durable_message" && entry.message.content.some(block => block.type === "text" && block.text === `plugin-apply:${expected + 1}`)).length, 1);
    assert.equal(after.filter(entry => entry.type === "turn_result" && entry.turnId === `continued-${expected}`).length, 1);
  } finally {
    await resumed.handle.dispose();
  }
  const stable = (await storage.persistence.load()).entries;
  const reopenStorage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  const reopenCounters = { prepares: 0, sends: 0 };
  const reopened = await resumeAgentSession({ sessionId, storage: reopenStorage, config: config(root), dependencies: dependencies(reopenCounters),
    agentLoopFactory: deployment(root), collectFileArtifacts: false });
  try {
    assert.equal(reopenCounters.prepares, 0);
    assert.equal(reopenCounters.sends, 0);
    assert.deepEqual((await reopenStorage.persistence.load()).entries, stable);
  } finally {
    await reopened.handle.dispose();
  }
  console.log("W4_PLUGIN_STDIO_RESULT " + JSON.stringify({ expected, recoveryApply: 0, recoveryAppend: 0, explicitApply: 1, explicitSends: 1, reopenApply: 0, reopenSends: 0 }));
}

if (process.env.W4_PLUGIN_COLD_WORKER === "1") {
  await coldWorker();
} else {
  test("W4 real stdio sidecar carries plugin state through public fork and cold restore", { timeout: 60_000 }, async () => {
    const root = await mkdtemp(join(tmpdir(), "w4-plugin-stdio-"));
    const previousPilotHome = process.env.PILOT_HOME;
    process.env.PILOT_HOME = root;
    try {
      await installPlugin(root);
      const sessionId = "web:w4-plugin-source";
      const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
      await storage.restore();
      const counters = { prepares: 0, sends: 0 };
      const created = createAgentSessionWithStorage({ sessionId, storage, transcript: storage.transcript, config: config(root),
        dependencies: dependencies(counters), agentLoopFactory: deployment(root), collectFileArtifacts: false });
      try {
        for (const turnId of ["first", "second"]) {
          for await (const event of created.session.submit({ type: "text", text: turnId }, { turnId })) {
            if (event.type === "turn_completed") assert.equal(event.result.type, "success");
          }
        }
      } finally {
        await created.handle.dispose();
      }
      assert.equal(counters.prepares, 2);
      assert.equal(counters.sends, 2);
      const original = (await storage.persistence.load()).entries;
      const snapshots = original.filter(entry => entry.type === "session_metadata" && entry.metadata.loopPluginStateHistory);
      assert.equal(snapshots.length, 2);
      const fork = await forkWebSession({ sessionKey: sessionId, fromEntryId: snapshots[0]!.entryId }, { projectRoot: root, pilotHome: root });
      assert.deepEqual(fork.recovery?.plugins, { status: "restored", entryId: snapshots[0]!.entryId, sequence: snapshots[0]!.sequence });
      const childStorage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: fork.newSessionKey });
      const childEntries = (await childStorage.persistence.load()).entries;
      assert.equal(childEntries.some(entry => entry.entryId === snapshots[1]!.entryId), false);
      assert.deepEqual(childEntries.filter(entry => entry.type === "session_metadata" && entry.metadata.loopPluginStateHistory).map(entry => entry.entryId), [snapshots[0]!.entryId]);
      await childStorage.dispose();
      await storage.dispose();
      for (const [id, expected] of [[sessionId, 2], [fork.newSessionKey, 1]] as const) {
        const child = spawnSync(process.execPath, ["--import", "tsx", fileURLToPath(import.meta.url)], {
          cwd: process.cwd(),
          env: { ...process.env, W4_PLUGIN_COLD_WORKER: "1", W4_PLUGIN_ROOT: root, W4_PLUGIN_SESSION_ID: id, W4_PLUGIN_EXPECTED: String(expected), PILOT_HOME: root },
          encoding: "utf8",
          timeout: 45_000,
        });
        assert.equal(child.status, 0, child.stdout + child.stderr);
        assert.equal(child.signal, null);
        const line = child.stdout.split("\n").find(value => value.startsWith("W4_PLUGIN_STDIO_RESULT "));
        assert.ok(line, child.stdout + child.stderr);
        assert.deepEqual(JSON.parse(line!.slice("W4_PLUGIN_STDIO_RESULT ".length)), { expected, recoveryApply: 0, recoveryAppend: 0, explicitApply: 1, explicitSends: 1, reopenApply: 0, reopenSends: 0 });
      }
    } finally {
      if (previousPilotHome === undefined) delete process.env.PILOT_HOME;
      else process.env.PILOT_HOME = previousPilotHome;
      await rm(root, { recursive: true, force: true });
    }
  });
}
