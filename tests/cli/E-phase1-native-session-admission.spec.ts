import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import type { AgentLoopRunResult } from "../../src/agent/loop/AgentLoop.js";
import type { AgentLoopRunner } from "../../src/agent/turn/TurnRunner.js";
import { createLocalGateway, type CreateLocalGatewayOptions } from "../../src/cli/createLocalGateway.js";
import { GatewaySessionHistoryBundle } from "../../src/cli/GatewaySessionHistoryBundle.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../src/session/index.js";
import type { SessionTitlePort } from "../../src/session/title/SessionTitlePort.js";
import { projectAgentTranscriptEntries } from "../../src/session/projection/AgentTranscriptProjections.js";

const CONFIG = `
schemaVersion: 1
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

async function fixture(t: test.TestContext,
  createRunner: NonNullable<CreateLocalGatewayOptions["__testAgentLoopFactory"]> = () => runner(),
  titleProvider: SessionTitlePort = { providerId: "test", generate: async () => null },
  configureStorage?: (storage: ReturnType<typeof createAgentProjectSessionStorage>) => void,
  config = CONFIG) {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-E-native-"));
  await writeFile(join(root, "pilotdeck.yaml"), config);
  const storages: ReturnType<typeof createAgentProjectSessionStorage>[] = [];
  const lifecycle: string[] = [];
  const local = createLocalGateway({
    projectRoot: root,
    pilotHome: root,
    permissionMode: "bypassPermissions",
    sessionTitleProviderFactory: () => titleProvider,
    nativeSessionStorage: {
      getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
      createSessionStorage(input) {
        const storage = createAgentProjectSessionStorage(input);
        const index = storages.length;
        storages.push(storage);
        const restore = storage.restore.bind(storage);
        const dispose = storage.dispose.bind(storage);
        storage.restore = async () => {
          lifecycle.push(`restore:${index}`);
          return restore();
        };
        storage.dispose = async () => {
          await dispose();
          lifecycle.push(`closed:${index}`);
        };
        configureStorage?.(storage);
        return storage;
      },
    },
    __testAgentLoopFactory: createRunner,
  });
  t.after(async () => {
    await local.dispose();
    await rm(root, { recursive: true, force: true });
  });
  const submit = async (sessionKey: string, runId: string) => {
    const events = [];
    for await (const event of local.gateway.submitTurn({
      sessionKey, runId, projectKey: root, channelKey: "test", message: "test prompt",
    })) events.push(event);
    assert.ok(events.some(event => event.type === "turn_completed"), JSON.stringify(events));
    assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
    assert.equal(events.some(event => event.type === "error"), false, JSON.stringify(events));
    return events;
  };
  return { root, local, storages, lifecycle, submit };
}

function runner(nativeCost?: number): AgentLoopRunner {
  return {
    snapshotFileState: () => ({}),
    async *run(input) {
      const result: AgentLoopRunResult["result"] = {
        type: "success", sessionId: input.turn.sessionId, turnId: input.turn.turnId,
        finalMessage: { role: "assistant", content: [{ type: "text", text: "ok" }] },
        stopReason: "completed", usage: nativeCost === undefined ? {} : { nativeCost }, permissionDenials: [], turns: 1,
        startedAt: "2026-10-19T00:00:00.000Z", completedAt: "2026-10-19T00:00:00.001Z",
      };
      yield { type: "turn_completed", sessionId: input.turn.sessionId, turnId: input.turn.turnId, result };
      return { result, messages: input.turn.messages };
    },
  };
}

test("native rename and tag restore live and cold histories and release temporary writers", async t => {
  const { root, local, storages, submit } = await fixture(t);
  await submit("metadata/a", "before");
  const storage = storages.find(value => value.transcriptPath.endsWith("/metadata-a.jsonl"))!;
  await local.gateway.renameSession!({ sessionKey: "metadata/a", projectKey: root, value: "Pinned title" });
  assert.equal(existsSync(`${storage.transcriptPath}.writer.lock`), false);
  await local.gateway.tagSession!({ sessionKey: "metadata/a", projectKey: root, value: "review" });
  assert.equal(existsSync(`${storage.transcriptPath}.writer.lock`), false);
  await submit("metadata/a", "after");
  await local.gateway.tagSession!({ sessionKey: "metadata/a", projectKey: root, value: "done" });
  const { entries } = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: "metadata/a" });
  const view = projectAgentTranscriptEntries(entries);
  assert.equal(view.metadata.title, "Pinned title");
  assert.equal(view.metadata.titleSource, "user");
  assert.equal(view.metadata.tag, "done");
  assert.equal(new Set(entries.map(entry => entry.sequence)).size, entries.length);
  const before = await readFile(storage.transcriptPath, "utf8");
  const files = await readdir(storage.chatDir);
  await assert.rejects(local.gateway.renameSession!({ sessionKey: "metadata-a", projectKey: root, value: "alias" }));
  assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
  assert.deepEqual(await readdir(storage.chatDir), files);
  await writeFile(storage.transcriptPath, `${before}{broken\n`);
  for (const operation of ["renameSession", "tagSession"] as const) {
    await assert.rejects(local.gateway[operation]!({ sessionKey: "metadata/a", projectKey: root, value: "bad" }));
    assert.equal(await readFile(storage.transcriptPath, "utf8"), `${before}{broken\n`);
    assert.equal(existsSync(`${storage.transcriptPath}.writer.lock`), false);
  }
  await local.gateway.renameSession!({ sessionKey: "empty", projectKey: root, value: "New" });
  const empty = storages.find(value => value.transcriptPath.endsWith("/empty.jsonl"))!;
  assert.equal(existsSync(`${empty.transcriptPath}.writer.lock`), false);
});

test("native reload consumes metadata committed during old-owner drain and retains nonzero costs", async t => {
  const titleReady = gate();
  const releaseTitle = gate();
  const appended = gate();
  const acknowledge = gate();
  const cancelled = gate();
  let titleCalls = 0;
  let generations = 0;
  let held = false;
  const { root, local, storages, lifecycle, submit } = await fixture(t,
    () => runner(++generations === 1 ? 0.25 : 0.5), {
      providerId: "metadata-gate",
      async generate(input) {
        titleCalls += 1;
        if (titleCalls > 1) return "stale replacement title";
        input.signal?.addEventListener("abort", () => cancelled.open(), { once: true });
        titleReady.open();
        await releaseTitle.promise;
        return "durable original title";
      },
    }, storage => {
      const append = storage.persistence.append.bind(storage.persistence);
      storage.persistence.append = async entry => {
        await append(entry);
        if (!held && entry.type === "session_metadata" && entry.metadata.aiTitle === "durable original title") {
          held = true;
          appended.open();
          await acknowledge.promise;
        }
      };
    });
  try {
    await submit("ack", "before");
    await titleReady.promise;
    releaseTitle.open();
    await appended.promise;
    const old = storages.find(value => value.transcriptPath.endsWith("/ack.jsonl") &&
      lifecycle.includes(`restore:${storages.indexOf(value)}`))!;
    await local.gateway.reloadExtensions!({ projectKey: root });
    let settled = false;
    const reloading = submit("ack", "after").finally(() => { settled = true; });
    await cancelled.promise;
    assert.equal(settled, false);
    assert.equal(existsSync(`${old.transcriptPath}.writer.lock`), true);
    acknowledge.open();
    await reloading;
    assert.equal(titleCalls, 1, "restored metadata must suppress replacement title generation");
    const current = storages.filter(value => value.transcriptPath.endsWith("/ack.jsonl") &&
      lifecycle.includes(`restore:${storages.indexOf(value)}`)).at(-1)!;
    const live = current.projections.snapshot();
    assert.equal((live.values["agent-transcript.turn-summary"] as { usage: { nativeCost: number } }).usage.nativeCost, 0.75);
    await local.dispose();
    const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "ack" });
    try {
      const history = await cold.restore();
      const view = projectAgentTranscriptEntries(history.entries);
      assert.equal(view.usage.nativeCost, 0.75);
      assert.equal(view.metadata.aiTitle, "durable original title");
      assert.deepEqual(JSON.parse(JSON.stringify(cold.projections.snapshot())), JSON.parse(JSON.stringify(live)));
    } finally {
      await cold.dispose();
    }
  } finally {
    releaseTitle.open();
    acknowledge.open();
  }
});

for (const operation of ["renameSession", "tagSession"] as const) {
  test(`native ${operation} holds original reservation through write failure and permits explicit retry`, async t => {
    const writing = gate();
    const release = gate();
    const failure = new Error("metadata save failed before append");
    let fail = true;
    const { root, local, storages, submit } = await fixture(t, () => runner(), undefined, storage => {
      const append = storage.persistence.append.bind(storage.persistence);
      storage.persistence.append = async entry => {
        if (fail && entry.type === "session_metadata" && entry.turnId.startsWith("sdk-")) {
          fail = false;
          writing.open();
          await release.promise;
          throw failure;
        }
        await append(entry);
      };
    });
    try {
      await submit("reserved", "before");
      const pending = local.gateway[operation]!({ sessionKey: "reserved", projectKey: root, value: "value" });
      const rejected = assert.rejects(pending, error => error === failure);
      await writing.promise;
      for (const competing of ["renameSession", "tagSession"] as const) {
        await assert.rejects(local.gateway[competing]!({ sessionKey: "reserved", projectKey: root, value: "other" }),
          (error: { code?: string }) => error.code === "SESSION_BUSY");
      }
      await assert.rejects(local.gateway.replaceLastTurn({ sessionKey: "reserved", projectKey: root,
        expectedTurnId: "before", replacementTurnId: "replacement" }));
      await assert.rejects(local.gateway.forkSession({ sessionKey: "reserved", projectKey: root, fromEntryId: "irrelevant" }));
      const events = [];
      for await (const event of local.gateway.submitTurn({ sessionKey: "reserved", projectKey: root,
        channelKey: "test", runId: "competing", message: "must not execute" })) events.push(event);
      assert.equal(events.some(event => event.type === "input_accepted"), false);
      assert.ok(events.some(event => event.type === "error"));
      release.open();
      await rejected;
      const storage = storages.find(value => value.transcriptPath.endsWith("/reserved.jsonl"))!;
      assert.equal(existsSync(`${storage.transcriptPath}.writer.lock`), false);
      await local.gateway[operation]!({ sessionKey: "reserved", projectKey: root, value: "retry" });
      assert.equal(existsSync(`${storage.transcriptPath}.writer.lock`), false);
      await submit("reserved", "after");
      const { entries } = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: "reserved" });
      assert.deepEqual(entries.filter(entry => entry.type === "accepted_input").map(entry => entry.turnId), ["before", "after"]);
    } finally {
      release.open();
    }
  });
}

test("native metadata updates reject active turns and prepared replacements before creating a writer", async t => {
  const running = gate();
  const release = gate();
  let hold = false;
  const { root, local, storages, submit } = await fixture(t, () => ({
    snapshotFileState: () => ({}),
    async *run(input) {
      if (hold) {
        running.open();
        await release.promise;
      }
      return yield* runner().run(input);
    },
  }));
  try {
    await submit("busy", "before");
    hold = true;
    const active = submit("busy", "active");
    await running.promise;
    const count = storages.length;
    for (const operation of ["renameSession", "tagSession"] as const) {
      await assert.rejects(local.gateway[operation]!({ sessionKey: "busy", projectKey: root, value: "blocked" }),
        (error: { code?: string }) => error.code === "SESSION_BUSY");
    }
    assert.equal(storages.length, count);
    release.open();
    await active;
    const replacement = await local.gateway.replaceLastTurn({ sessionKey: "busy", projectKey: root,
      expectedTurnId: "active", replacementTurnId: "replacement" });
    const preparedCount = storages.length;
    for (const operation of ["renameSession", "tagSession"] as const) {
      await assert.rejects(local.gateway[operation]!({ sessionKey: "busy", projectKey: root, value: "blocked" }),
        (error: { code?: string }) => error.code === "SESSION_BUSY");
    }
    assert.equal(storages.length, preparedCount);
    await local.gateway.finalizeLastTurnReplacement!({ sessionKey: "busy", projectKey: root,
      transactionId: replacement.transactionId!, action: "rollback" });
    await local.gateway.tagSession!({ sessionKey: "busy", projectKey: root, value: "released" });
  } finally {
    release.open();
  }
});

for (const [operation, depth] of [["close", 1], ["shutdown", 1], ["close", 2], ["shutdown", 2]] as const) {
  test(`native Gateway ${operation} waits for continuation depth ${depth} before releasing its parent`, async t => {
    const childStarted = gate();
    const childDraining = gate();
    const releaseChild = gate();
    const disposals: string[] = [];
    const sessionIds: string[] = [];
    let childSignal: AbortSignal | undefined;
    const { root, local, storages, submit } = await fixture(t, ({ config, dependencies }) => {
      let sessionId: string | undefined;
      return {
        snapshotFileState: () => ({}),
        async *run(input) {
          sessionId = input.turn.sessionId;
          const currentDepth = config.subagentDepth ?? 0;
          sessionIds[currentDepth] = sessionId;
          if (currentDepth < depth) {
            const results = await dependencies.tools.scheduler.executeAll([{
              id: "start-child", name: "subagent", input: {
                description: "Hold child", prompt: "Wait for close.", subagent_type: "general-purpose",
              },
            }], {
              sessionId, turnId: input.turn.turnId, cwd: config.cwd,
              permissionMode: config.permissionMode, permissionContext: config.permissionContext,
              canPrompt: false, currentToolCallId: "start-child",
            } as never);
            const result = results[0];
            assert.equal(result?.type, "success", JSON.stringify(result));
            assert.ok(result?.type === "success" && (result.data as { subagentId: string }).subagentId);
            return yield* runner().run(input);
          }
          childSignal = input.execution?.abortSignal;
          assert.ok(childSignal);
          childStarted.open();
          if (!childSignal.aborted) {
            await new Promise<void>(resolve => childSignal!.addEventListener("abort", () => resolve(), { once: true }));
          }
          const result: AgentLoopRunResult["result"] = {
            type: "aborted", sessionId, turnId: input.turn.turnId, stopReason: "aborted_streaming",
            usage: {}, permissionDenials: [], turns: 1,
            startedAt: "now", completedAt: "now",
          };
          yield { type: "turn_completed", sessionId, turnId: input.turn.turnId, result };
          return { result, messages: input.turn.messages };
        },
        async dispose() {
          if ((config.subagentDepth ?? 0) === depth) {
            childDraining.open();
            await releaseChild.promise;
          }
          disposals.push(sessionId!);
        },
      };
    }, undefined, undefined, CONFIG.replace("  maxOutputTokens: 1024", "  maxOutputTokens: 1024\n  subagents:\n    maxDepth: 2"));
    try {
      await submit("tree", "parent-turn");
      await childStarted.promise;
      assert.equal(sessionIds.length, depth + 1);
      const parent = storages.find(value => value.transcriptPath.endsWith("/tree.jsonl"))!;
      const paths = [parent.transcriptPath];
      let subagentsDir = parent.subagentsDir;
      for (const id of sessionIds.slice(1)) {
        paths.push(join(subagentsDir, `${id}.jsonl`));
        subagentsDir = join(parent.chatDir, id, "subagents");
      }
      for (const path of paths) assert.equal(existsSync(`${path}.writer.lock`), true, path);
      let settled = false;
      const closing = Promise.resolve(operation === "close"
        ? local.gateway.closeSession({ sessionKey: "tree", reason: "parent-close" })
        : local.dispose()).finally(() => { settled = true; });
      await childDraining.promise;
      assert.equal(childSignal?.aborted, true);
      assert.equal(settled, false);
      assert.deepEqual(disposals, []);
      for (const path of paths) assert.equal(existsSync(`${path}.writer.lock`), true, path);
      releaseChild.open();
      await closing;
      assert.deepEqual(disposals, [...sessionIds].reverse());
      for (const path of paths) assert.equal(existsSync(`${path}.writer.lock`), false, path);
      const entries = (await readFile(paths.at(-1)!, "utf8")).trim().split("\n").map(line => JSON.parse(line));
      assert.equal(entries.filter(entry => entry.type === "turn_result").length, 1);
      assert.equal(entries.find(entry => entry.type === "turn_result").result.type, "aborted");
    } finally {
      releaseChild.open();
    }
  });
}

test("local native reload closes the old writer before restoring its replacement", async t => {
  const { root, local, storages, lifecycle, submit } = await fixture(t);
  await submit("reload", "before");
  const first = storages.find(storage => storage.transcriptPath.endsWith("/reload.jsonl") &&
    lifecycle.includes(`restore:${storages.indexOf(storage)}`))!;
  const oldIndex = storages.indexOf(first);
  assert.equal(existsSync(`${first.transcriptPath}.writer.lock`), true);
  await local.gateway.reloadExtensions!({ projectKey: root });
  await submit("reload", "after");
  const restoreIndex = lifecycle.findIndex((value, index) => index > lifecycle.indexOf(`closed:${oldIndex}`) && value.startsWith("restore:"));
  assert.ok(lifecycle.includes(`closed:${oldIndex}`));
  assert.ok(restoreIndex > lifecycle.indexOf(`closed:${oldIndex}`), lifecycle.join(","));
  const { entries } = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: "reload" });
  assert.deepEqual(entries.filter(entry => entry.type === "accepted_input").map(entry => entry.turnId), ["before", "after"]);
  assert.equal(new Set(entries.map(entry => entry.sequence)).size, entries.length);
});

test("native Gateway reload preserves an open original domain bracket through later turns", async t => {
  const { root, local, storages, lifecycle, submit } = await fixture(t);
  const restoredStorage = (path: string) => [...storages].reverse().find(value => value.transcriptPath === path
    && lifecycle.includes(`restore:${storages.indexOf(value)}`)
    && !lifecycle.includes(`closed:${storages.indexOf(value)}`))!;
  await submit("open-domain", "before");
  const path = storages.find(value => value.transcriptPath.endsWith("/open-domain.jsonl"))!.transcriptPath;
  const old = restoredStorage(path);
  await old.events.append("open-domain", "unresolved", { type: "turn_started" });
  await old.events.append("open-domain", "unresolved", { type: "step_started", step: 1 });
  const durablePrefix = await readFile(old.transcriptPath, "utf8");
  await local.gateway.reloadExtensions!({ projectKey: root });
  await submit("open-domain", "after");
  const current = restoredStorage(path);
  assert.notEqual(current, old);
  assert.ok(lifecycle.indexOf(`closed:${storages.indexOf(old)}`)
    < lifecycle.indexOf(`restore:${storages.indexOf(current)}`), lifecycle.join(","));
  assert.equal(existsSync(`${current.transcriptPath}.writer.lock`), true);
  const beforeRejections = await readFile(current.transcriptPath, "utf8");
  assert.ok(beforeRejections.startsWith(durablePrefix));
  await assert.rejects(current.events.append("open-domain", "unresolved", { type: "turn_started" }), /already started/);
  await assert.rejects(current.events.append("open-domain", "unresolved", { type: "step_started", step: 2 }), /already has open step 1/);
  assert.equal(await readFile(current.transcriptPath, "utf8"), beforeRejections);
  await current.events.append("open-domain", "unresolved", { type: "step_completed", step: 1, outcome: "aborted" });
  await current.events.append("open-domain", "unresolved", { type: "turn_result", result: {
    type: "aborted", sessionId: "open-domain", turnId: "unresolved", stopReason: "aborted_streaming",
    usage: {}, permissionDenials: [], turns: 1, startedAt: "now", completedAt: "now",
  } });
  await local.gateway.closeSession({ sessionKey: "open-domain", reason: "cold-verify" });
  const closedBody = await readFile(current.transcriptPath, "utf8");
  const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "open-domain" });
  try {
    const { entries } = await cold.restore();
    assert.equal(entries.filter(entry => entry.type === "turn_started" && entry.turnId === "unresolved").length, 1);
    assert.equal(entries.filter(entry => entry.type === "turn_result" && entry.turnId === "unresolved").length, 1);
    await assert.rejects(cold.events.append("open-domain", "unresolved", { type: "step_started", step: 2 }), /cannot follow the result/);
    assert.equal(new Set(entries.map(entry => entry.sequence)).size, entries.length);
    assert.deepEqual(entries.filter(entry => entry.type === "accepted_input").map(entry => entry.turnId), ["before", "after"]);
    assert.equal(await readFile(cold.transcriptPath, "utf8"), closedBody);
  } finally {
    await cold.dispose();
  }
});

test("native reload rolls back a failed replacement generation before explicit retry", async t => {
  let failRestore = false;
  let executions = 0;
  const failure = new Error("replacement generation restore failed");
  const { root, local, storages, lifecycle, submit } = await fixture(t, () => ({
    snapshotFileState: () => ({}),
    async *run(input) { executions += 1; return yield* runner().run(input); },
  }), undefined, storage => {
    const restore = storage.restore.bind(storage);
    storage.restore = async () => {
      if (failRestore && storage.transcriptPath.endsWith("/failed-reload.jsonl")) {
        failRestore = false;
        await restore();
        throw failure;
      }
      return restore();
    };
  });
  await submit("failed-reload", "original");
  const old = storages.find(value => value.transcriptPath.endsWith("/failed-reload.jsonl"))!;
  const oldIndex = storages.indexOf(old);
  const before = await readFile(old.transcriptPath, "utf8");
  await local.gateway.reloadExtensions!({ projectKey: root });
  failRestore = true;
  const events = [];
  for await (const event of local.gateway.submitTurn({ sessionKey: "failed-reload", projectKey: root,
    runId: "failed", channelKey: "test", message: "must-not-run" })) events.push(event);
  assert.equal(events.some(event => event.type === "error"), true, JSON.stringify(events));
  assert.equal(events.some(event => event.type === "input_accepted" || event.type === "turn_completed"), false, JSON.stringify(events));
  assert.equal(executions, 1);
  const failedStorage = storages.find((value, index) => index > oldIndex && value.transcriptPath === old.transcriptPath)!;
  assert.ok(failedStorage);
  const failedIndex = storages.indexOf(failedStorage);
  assert.ok(lifecycle.indexOf(`closed:${oldIndex}`) < lifecycle.indexOf(`restore:${failedIndex}`), lifecycle.join(","));
  assert.equal(lifecycle.filter(value => value === `closed:${failedIndex}`).length, 1);
  assert.equal(existsSync(`${old.transcriptPath}.writer.lock`), false);
  const afterFailure = await readFile(old.transcriptPath, "utf8");
  const accepted = (body: string) => body.trim().split("\n").map(line => JSON.parse(line))
    .filter(entry => entry.type === "accepted_input").map(entry => entry.turnId);
  assert.deepEqual(accepted(afterFailure), accepted(before));
  await submit("failed-reload", "retry");
  assert.equal(executions, 2);
  const { entries } = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: "failed-reload" });
  assert.deepEqual(entries.filter(entry => entry.type === "accepted_input").map(entry => entry.turnId), ["original", "retry"]);
});

test("local native fork drains its source and rejects alias or malformed history before target creation", async t => {
  const { root, local, storages, submit } = await fixture(t);
  const sessionKey = "channel/a";
  await submit(sessionKey, "original");
  const source = storages.find(storage => storage.transcriptPath.endsWith("/channel-a.jsonl"))!;
  const { entries } = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: sessionKey });
  const entryId = entries.find(entry => entry.type === "accepted_input")!.entryId!;
  const before = await readFile(source.transcriptPath, "utf8");
  const files = await readdir(source.chatDir);
  await assert.rejects(local.gateway.forkSession({ sessionKey: "channel-a", projectKey: root, fromEntryId: entryId }));
  assert.equal(await readFile(source.transcriptPath, "utf8"), before);
  assert.deepEqual(await readdir(source.chatDir), files);
  const fork = await local.gateway.forkSession({ sessionKey, projectKey: root, fromEntryId: entryId });
  assert.equal(existsSync(`${source.transcriptPath}.writer.lock`), false);
  const forkStorage = storages.find(storage => storage.transcriptPath.endsWith(`/${fork.newSessionKey}.jsonl`))!;
  assert.equal(existsSync(`${forkStorage.transcriptPath}.writer.lock`), false);
  await writeFile(source.transcriptPath, `${before}{broken\n`);
  const malformed = await readFile(source.transcriptPath, "utf8");
  const afterFork = await readdir(source.chatDir);
  await assert.rejects(local.gateway.forkSession({ sessionKey, projectKey: root, fromEntryId: entryId }));
  assert.equal(await readFile(source.transcriptPath, "utf8"), malformed);
  assert.deepEqual(await readdir(source.chatDir), afterFork);
});

test("local native delete validates original identity and bad history before removing files", async t => {
  const { root, local, storages, submit } = await fixture(t);
  await submit("delete/a", "original");
  const storage = storages.find(storage => storage.transcriptPath.endsWith("/delete-a.jsonl"))!;
  const before = await readFile(storage.transcriptPath, "utf8");
  await assert.rejects(local.gateway.deleteSession!({ sessionKey: "delete-a", projectKey: root }));
  assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
  await local.gateway.forkSession({ sessionKey: "delete/a", projectKey: root,
    fromEntryId: JSON.parse(before.split("\n").find(line => line.includes('"accepted_input"'))!).entryId });
  await writeFile(storage.transcriptPath, `${before}{broken\n`);
  const malformed = await readFile(storage.transcriptPath, "utf8");
  await assert.rejects(local.gateway.deleteSession!({ sessionKey: "delete/a", projectKey: root }));
  assert.equal(await readFile(storage.transcriptPath, "utf8"), malformed);
  assert.equal(existsSync(`${storage.transcriptPath}.writer.lock`), false);
  await writeFile(storage.transcriptPath, before);
  await local.gateway.deleteSession!({ sessionKey: "delete/a", projectKey: root });
  assert.equal(existsSync(storage.transcriptPath), false);
  assert.equal(existsSync(`${storage.transcriptPath}.writer.lock`), false);
});

for (const corruption of ["duplicate-id", "sequence", "parent-cycle"] as const) {
  test(`native Gateway rejects ${corruption} history at read, archive and write admission without modifying it`, async t => {
    let executions = 0;
    const { root, local, storages, submit } = await fixture(t, () => ({
      snapshotFileState: () => ({}),
      async *run(input) { executions += 1; return yield* runner().run(input); },
    }));
    const sessionKey = `invalid-${corruption}`;
    await submit(sessionKey, "original");
    await local.gateway.closeSession({ sessionKey, reason: "corrupt-fixture" });
    const storage = storages.find(value => value.transcriptPath.endsWith(`/${sessionKey}.jsonl`))!;
    const original = await readFile(storage.transcriptPath, "utf8");
    const entries = original.trim().split("\n").map(line => JSON.parse(line));
    assert.ok(entries.length >= 2);
    const fromEntryId = entries.find(entry => entry.type === "accepted_input").entryId;
    if (corruption === "duplicate-id") {
      entries[1].entryId = entries[0].entryId;
      entries[1].parentEntryId = null;
    }
    else if (corruption === "sequence") entries[1].sequence = entries[0].sequence;
    else {
      entries[0].parentEntryId = entries[1].entryId;
      entries[1].parentEntryId = entries[0].entryId;
    }
    const damaged = `${entries.map(entry => JSON.stringify(entry)).join("\n")}\n`;
    await writeFile(storage.transcriptPath, damaged);
    const files = (await readdir(storage.chatDir)).sort();
    const checkpoint = await readFile(storage.projectionCheckpointPath);
    const unchanged = async () => {
      assert.equal(await readFile(storage.transcriptPath, "utf8"), damaged);
      assert.deepEqual((await readdir(storage.chatDir)).sort(), files);
      assert.deepEqual(await readFile(storage.projectionCheckpointPath), checkpoint);
      assert.equal(existsSync(`${storage.transcriptPath}.writer.lock`), false);
      assert.equal(executions, 1);
    };
    const input = { sessionKey, projectKey: root };
    assert.ok(local.gateway.exportSessionTranscript);
    assert.ok(local.gateway.nativeArchiveManifest);
    assert.ok(local.gateway.nativeArchiveEntries);
    assert.ok(local.gateway.renameSession);
    assert.ok(local.gateway.deleteSession);
    const validationError = corruption === "duplicate-id" ? /entryId must be unique/
      : corruption === "sequence" ? /sequence must increase strictly/ : /parent cycle/;
    for (const operation of [
      () => local.gateway.readSessionMessages(input),
      () => local.gateway.exportSessionTranscript!(input),
      () => local.gateway.nativeArchiveManifest!(input),
      () => local.gateway.nativeArchiveEntries!(input),
      () => local.gateway.forkSession({ ...input, fromEntryId }),
      () => local.gateway.replaceLastTurn({ ...input, expectedTurnId: "original", replacementTurnId: "replacement" }),
      () => local.gateway.renameSession!({ ...input, value: "must-not-save" }),
      () => local.gateway.deleteSession!(input),
    ]) {
      await assert.rejects(operation, validationError);
      await unchanged();
    }
    const events = [];
    for await (const event of local.gateway.submitTurn({ ...input, runId: "must-not-execute", channelKey: "test", message: "no" })) {
      events.push(event);
    }
    assert.equal(events.some(event => event.type === "error"), true, JSON.stringify(events));
    assert.equal(events.some(event => event.type === "input_accepted" || event.type === "turn_completed"), false, JSON.stringify(events));
    await unchanged();
  });
}

test("local native accepted replacement drains, finalizes and resumes through validated storage", async t => {
  const { root, local, storages, submit } = await fixture(t);
  await submit("replace", "old");
  await local.gateway.replaceLastTurn({ sessionKey: "replace", projectKey: root, expectedTurnId: "old", replacementTurnId: "new" });
  await submit("replace", "new");
  const storage = storages.find(storage => storage.transcriptPath.endsWith("/replace.jsonl"))!;
  assert.equal(existsSync(`${storage.transcriptPath}.writer.lock`), false);
  assert.equal((await readdir(storage.chatDir)).some(name => name.includes(".replace.")), false);
  await submit("replace", "next");
  const { entries } = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: "replace" });
  assert.deepEqual(entries.filter(entry => entry.type === "accepted_input").map(entry => entry.turnId), ["new", "next"]);
});

for (const failure of ["malformed-journal", "missing-backup", "unrelated-accepted-turn"] as const) {
  test(`native replacement preserves its pending transaction after ${failure} and allows explicit recovery`, async t => {
    let executions = 0;
    const { root, local, storages, submit } = await fixture(t, () => ({
      snapshotFileState: () => ({}),
      async *run(input) { executions += 1; return yield* runner().run(input); },
    }));
    const sessionKey = `replacement-${failure}`;
    await submit(sessionKey, "original");
    const storage = storages.find(value => value.transcriptPath.endsWith(`/${sessionKey}.jsonl`))!;
    const original = await readFile(storage.transcriptPath, "utf8");
    const prepared = await local.gateway.replaceLastTurn({ sessionKey, projectKey: root,
      expectedTurnId: "original", replacementTurnId: "replacement" });
    const journalPath = join(storage.chatDir, `.${sessionKey}.${prepared.transactionId}.replace.json`);
    const backupPath = join(storage.chatDir, `.${sessionKey}.${prepared.transactionId}.replace.bak`);
    const journal = await readFile(journalPath, "utf8");
    const backup = await readFile(backupPath, "utf8");
    const rewritten = await readFile(storage.transcriptPath, "utf8");
    if (failure === "malformed-journal") await writeFile(journalPath, "{broken");
    else if (failure === "missing-backup") await rm(backupPath);
    else {
      const value = JSON.parse(journal);
      value.replacementTurnId = "unrelated-never-accepted";
      await writeFile(journalPath, JSON.stringify(value));
      await writeFile(storage.transcriptPath, original);
    }
    const current = failure === "unrelated-accepted-turn" ? original : rewritten;
    const files = (await readdir(storage.chatDir)).sort();
    const damagedJournal = await readFile(journalPath, "utf8");
    await assert.rejects(local.gateway.finalizeLastTurnReplacement({ sessionKey, projectKey: root,
      transactionId: prepared.transactionId, action: failure === "unrelated-accepted-turn" ? "commit" : "rollback" }));
    assert.equal(await readFile(storage.transcriptPath, "utf8"), current);
    assert.equal(await readFile(journalPath, "utf8"), damagedJournal);
    if (failure !== "missing-backup") assert.equal(await readFile(backupPath, "utf8"), backup);
    assert.deepEqual((await readdir(storage.chatDir)).sort(), files);
    assert.equal(existsSync(`${storage.transcriptPath}.writer.lock`), false);
    const blocked = [];
    for await (const event of local.gateway.submitTurn({ sessionKey, projectKey: root,
      runId: "other", channelKey: "test", message: "must-not-run" })) blocked.push(event);
    assert.equal(blocked.some(event => event.type === "input_accepted" || event.type === "turn_completed"), false);
    assert.equal(blocked.some(event => event.type === "error"), true);
    assert.equal(executions, 1);
    assert.equal(await readFile(storage.transcriptPath, "utf8"), current);
    await writeFile(journalPath, journal);
    if (failure === "missing-backup") await writeFile(backupPath, backup);
    await local.gateway.finalizeLastTurnReplacement({ sessionKey, projectKey: root,
      transactionId: prepared.transactionId, action: "rollback" });
    assert.equal(await readFile(storage.transcriptPath, "utf8"), original);
    assert.equal(existsSync(journalPath), false);
    assert.equal(existsSync(backupPath), false);
    assert.equal(existsSync(`${storage.transcriptPath}.writer.lock`), false);
    await submit(sessionKey, "next");
    assert.equal(executions, 2);
    const { entries } = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: sessionKey });
    assert.deepEqual(entries.filter(entry => entry.type === "accepted_input").map(entry => entry.turnId), ["original", "next"]);
  });
}

test("timed-out native replacement finalizes only after its original execution actually drains", { timeout: 2000 }, async t => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let resolveFinalized!: () => void;
  let rejectFinalized!: (error: unknown) => void;
  const finalized = new Promise<void>((resolve, reject) => { resolveFinalized = resolve; rejectFinalized = reject; });
  void finalized.catch(() => undefined);
  const finalize = GatewaySessionHistoryBundle.prototype.finalizeLastTurnReplacement;
  t.mock.method(GatewaySessionHistoryBundle.prototype, "finalizeLastTurnReplacement", async function (
    this: GatewaySessionHistoryBundle, ...args: Parameters<typeof finalize>
  ) {
    try {
      const result = await finalize.apply(this, args);
      resolveFinalized();
      return result;
    } catch (error) { rejectFinalized(error); throw error; }
  });
  let hold = false;
  const { root, local, storages, submit } = await fixture(t, () => ({
    snapshotFileState: () => ({}),
    async *run(input) {
      if (hold) await gate;
      return yield* runner().run(input);
    },
  }));
  try {
    await submit("timeout", "old");
    await local.gateway.replaceLastTurn({ sessionKey: "timeout", projectKey: root, expectedTurnId: "old", replacementTurnId: "new" });
    hold = true;
    const events = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: "timeout", projectKey: root,
      channelKey: "test", runId: "new", message: "edited", timeoutMs: 20 })) events.push(event);
    assert.ok(events.some(event => event.type === "input_accepted"));
    assert.ok(events.some(event => event.type === "error" && event.code === "turn_timeout"), JSON.stringify(events));
    const storage = storages.find(storage => storage.transcriptPath.endsWith("/timeout.jsonl"))!;
    assert.equal(existsSync(`${storage.transcriptPath}.writer.lock`), true);
    assert.equal((await readdir(storage.chatDir)).some(name => name.includes(".replace.")), true);
    release();
    await finalized;
    assert.equal((await readdir(storage.chatDir)).some(name => name.includes(".replace.")), false);
    assert.equal(existsSync(`${storage.transcriptPath}.writer.lock`), false);
  } finally {
    release();
  }
});

for (const operation of ["reload", "delete", "shutdown"] as const) {
  test(`E-11 native Gateway ${operation} waits for its exact Loop and fences a late title`, async t => {
    const started = gate();
    const draining = gate();
    const releaseLoop = gate();
    const releaseTitle = gate();
    const titleFinished = gate();
    let titleSignal: AbortSignal | undefined;
    let titleCalls = 0;
    let loopDisposals = 0;
    const { root, local, storages, lifecycle, submit } = await fixture(t, () => ({
      ...runner(),
      async dispose() {
        loopDisposals += 1;
        draining.open();
        await releaseLoop.promise;
      },
    }), {
      providerId: "late-title",
      async generate(input) {
        if (++titleCalls > 1) return null;
        titleSignal = input.signal;
        started.open();
        await releaseTitle.promise;
        titleFinished.open();
        return "late old title";
      },
    });
    try {
      await submit("owner", "original");
      await started.promise;
      const storage = storages.find(value => value.transcriptPath.endsWith("/owner.jsonl") &&
        lifecycle.includes(`restore:${storages.indexOf(value)}`))!;
      let settled = false;
      const closing = Promise.resolve(operation === "reload"
        ? local.gateway.reloadExtensions!({ projectKey: root }).then(() => submit("owner", "replacement"))
        : operation === "delete"
          ? local.gateway.deleteSession!({ sessionKey: "owner", projectKey: root })
          : local.dispose()).finally(() => { settled = true; });
      await draining.promise;
      assert.equal(titleSignal?.aborted, true);
      assert.equal(settled, false);
      assert.equal(existsSync(`${storage.transcriptPath}.writer.lock`), true);
      releaseLoop.open();
      await closing;
      assert.equal(loopDisposals, 1);
      assert.equal(existsSync(`${storage.transcriptPath}.writer.lock`), operation === "reload");
      assert.ok(lifecycle.includes(`closed:${storages.indexOf(storage)}`));
      const before = existsSync(storage.transcriptPath) ? await readFile(storage.transcriptPath, "utf8") : undefined;
      releaseTitle.open();
      await titleFinished.promise;
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(existsSync(storage.transcriptPath) ? await readFile(storage.transcriptPath, "utf8") : undefined, before);
      if (operation === "delete") assert.equal(before, undefined);
    } finally {
      releaseLoop.open();
      releaseTitle.open();
    }
  });
}

function gate(): { promise: Promise<void>; open(): void } {
  let open!: () => void;
  return { promise: new Promise<void>(resolve => { open = resolve; }), open: () => open() };
}
