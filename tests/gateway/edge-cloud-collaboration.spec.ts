import { seedLegacyCollaboration } from "./legacyCollaborationFixture.js";
import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import sharp from "sharp";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import {
  createModelRuntime,
  type CanonicalModelEvent,
  type CanonicalModelRequest,
  type CanonicalToolCall,
} from "../../src/model/index.js";
import { createProjectId } from "../../src/pilot/index.js";
import { createAgentProjectSessionStorage } from "../../src/session/index.js";
import {
  prepareMaterial,
  materialBlock,
} from "../../src/agent/collaboration/material.js";
import {
  runIsolatedCommand,
  isolatedCommandsAvailable,
} from "../../src/agent/collaboration/check.js";
import { relativeName } from "../../src/agent/collaboration/workspace.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";

const hasIsolatedCommands = await isolatedCommandsAvailable();

const privateMarker = "private-customer-fixture";
const contract = "public-score-contract";
const sessionKey = "web:collaboration";
const call = (
  id: string,
  name: string,
  input: Record<string, unknown> = {},
): CanonicalToolCall => ({ id, name, input });

for (const scenario of [
  "accept",
  "withhold",
  "conflict",
  "request",
  "dependency",
  "revise-directory",
] as const) {
  test("edge-cloud gateway: " + scenario, async (t) => {
    const root = await mkdtemp(join(tmpdir(), "pilotdeck-delegation-"));
    const home = join(root, "home"),
      project = join(root, "project");
    const id = createProjectId(project),
      record = join(home, "projects", id);
    await mkdir(project);
    await mkdir(record, { recursive: true });
    await mkdir(join(home, "skills"));
    await writeFile(join(record, ".cwd"), project);
    await seedLegacyCollaboration(record, sessionKey);
    await writeFile(join(project, "public.txt"), contract);
    await writeFile(join(project, "private.txt"), privateMarker);
    await writeFile(
      join(home, "pilotdeck.yaml"),
      `schemaVersion: 1
agent: { model: test/ordinary, maxContextTokens: 65536, maxOutputTokens: 8192 }
extension: { builtinPluginsEnabled: { windows-skills: false, browser-use: false, funasr: false } }
memory: { enabled: false }
telemetry: { enabled: false }
router: { enabled: true, mode: edgeCloud, edgeCloud: { local: test/local, cloud: test/cloud } }
model:
  providers:
    test: { protocol: openai, url: "https://example.test/v1", apiKey: test-key, models: { ordinary: {}, local: {}, cloud: {} } }
`,
    );
    const requests: CanonicalModelRequest[] = [],
      reviews: CanonicalModelRequest[] = [];
    const gateway = createLocalGateway({
      projectRoot: project,
      pilotHome: home,
      builtinSkillsRoot: join(home, "skills"),
      env: {
        ...process.env,
        PILOT_HOME: home,
        PILOT_AGENT_MODEL: undefined,
        PILOTDECK_CONFIG_PATH: join(home, "pilotdeck.yaml"),
      },
      __testModelFactory: (snapshot) => ({
        ...createModelRuntime(snapshot.config.model),
        async *stream(
          r: CanonicalModelRequest,
        ): AsyncIterable<CanonicalModelEvent> {
          requests.push(structuredClone(r));
          const results = r.messages.flatMap((m) =>
            m.content.filter((b) => b.type === "tool_result"),
          );
          const has = (id: string) => results.some((b) => b.toolCallId === id);
          const wait = results
            .filter((b) => b.toolCallId.startsWith("wait"))
            .at(-1);
          let c: CanonicalToolCall | undefined;
          if (r.model === "cloud") {
            if (!has("worker-read"))
              c = call("worker-read", "read_file", { file_path: "public.txt" });
            else if (scenario === "request" && !has("more"))
              c = call("more", "request_material", {
                reason: "Please provide the public scoring constant.",
              });
            else if (!has("write"))
              c = call("write", "write_file", {
                file_path:
                  scenario === "revise-directory"
                    ? "app/main.txt"
                    : "answer.txt",
                content: JSON.stringify(r.messages).includes("Revised label")
                  ? "revised"
                  : "done",
              });
            else if (scenario === "revise-directory" && !has("write-extra"))
              c = call("write-extra", "write_file", {
                file_path: "app/notes.txt",
                content: "extra",
              });
            else if (
              scenario === "revise-directory" &&
              !has("verify") &&
              r.messages.some((m) =>
                m.content.some(
                  (b) =>
                    b.type === "text" &&
                    b.text.includes(
                      "Run a sandbox check on the final staged files",
                    ),
                ),
              )
            )
              c = call("verify", "run_check", {
                command: `node -e "require('node:assert/strict').ok(require('node:fs').statSync('app/main.txt').size)"`,
              });
          } else if (r.systemPrompt?.includes("executing worker")) {
            if (!has("write-local"))
              c = call("write-local", "write_file", {
                file_path: "next.txt",
                content: "second",
              });
          } else if (r.model === "local") {
            if (!has("private"))
              c = call("private", "read_file", { file_path: "private.txt" });
            else if (!has("public"))
              c = call("public", "read_file", { file_path: "public.txt" });
            else if (!has("dispatch"))
              c = call("dispatch", "agent", {
                key: "first",
                description: "public task",
                prompt: "Implement the public score contract",
                subagent_type: "cloud",
                materials: ["public.txt"],
                outputs:
                  scenario === "revise-directory"
                    ? ["app/main.txt"]
                    : ["answer.txt"],
                ...(scenario === "revise-directory"
                  ? {
                      output_directories: ["app/"],
                      requires_check: hasIsolatedCommands,
                    }
                  : {}),
              });
            else if (scenario === "withhold" && !has("direct"))
              c = call("direct", "respond_directly");
            else if (scenario === "dependency" && !has("dispatch-local"))
              c = call("dispatch-local", "agent", {
                key: "second",
                description: "dependent task",
                prompt: "Finish after first",
                subagent_type: "local",
                outputs: ["next.txt"],
                depends_on: ["first"],
              });
            else if (scenario !== "withhold" && !has("accept")) {
              if (
                scenario === "request" &&
                wait?.content.some(
                  (b) => b.type === "text" && b.text.includes("needs_material"),
                ) &&
                !has("release")
              )
                c = call("release", "answer_material", {
                  key: "first",
                  reply: "public constant: 17",
                });
              else if (
                wait &&
                wait.content.some(
                  (b) => b.type === "text" && b.text.includes('"review"'),
                )
              ) {
                if (scenario === "conflict")
                  await writeFile(join(project, "answer.txt"), "external edit");
                if (scenario === "revise-directory" && !has("update")) {
                  c = call("update", "update_task", {
                    key: "first",
                    message: "Revised label",
                  });
                } else if (
                  scenario === "revise-directory" &&
                  !wait.content.some(
                    (b) => b.type === "text" && b.text.includes('"read":true'),
                  )
                ) {
                  c = call("wait-" + results.length, "wait_tasks");
                } else c = call("accept", "accept_task", { key: "first" });
              } else c = call("wait-" + results.length, "wait_tasks");
            } else if (scenario === "dependency" && !has("accept-second")) {
              if (
                wait &&
                JSON.stringify(wait.content).includes("next.txt") &&
                JSON.stringify(wait.content).includes("second") &&
                results.at(-1)?.toolCallId !== "accept" &&
                wait.content.some(
                  (b) =>
                    b.type === "text" &&
                    /"key":"second".*?"status":"review"/s.test(b.text),
                )
              )
                c = call("accept-second", "accept_task", { key: "second" });
              else c = call("wait-" + results.length, "wait_tasks");
            } else if (scenario === "conflict" && !has("cancel"))
              c = call("cancel", "cancel_task", { key: "first" });
          }
          yield { type: "message_start", role: "assistant" };
          if (c) {
            yield { type: "tool_call_start", id: c.id, name: c.name };
            yield { type: "tool_call_end", toolCall: c };
          } else yield { type: "text_delta", text: "Finished." };
          yield { type: "message_end", finishReason: c ? "tool_call" : "stop" };
        },
        async complete(r: CanonicalModelRequest) {
          assert.equal(r.model, "local");
          reviews.push(structuredClone(r));
          return {
            role: "assistant",
            content: [
              {
                type: "text",
                text: JSON.stringify({ allow: scenario !== "withhold" }),
              },
            ],
            finishReason: "stop",
          };
        },
      }),
    });
    t.after(async () => {
      gateway.dispose();
      await rm(root, { recursive: true, force: true, maxRetries: 8 });
    });
    const events: GatewayEvent[] = [];
    for await (const event of gateway.gateway.submitTurn({
      projectKey: project,
      sessionKey,
      channelKey: "web",
      mode: "bypassPermissions",
      modelSelection: { mode: "auto" },
      message: "Use this private local context: " + privateMarker,
    }))
      events.push(event);
    assert.ok(
      events.some(
        (e) => e.type === "turn_completed" && e.finishReason === "completed",
      ),
      JSON.stringify(
        events.filter((e) =>
          ["error", "turn_completed", "tool_call_finished"].includes(e.type),
        ),
      ).slice(-2500),
    );
    const cloud = requests.filter((r) => r.model === "cloud");
    assert.equal(
      reviews.length,
      scenario === "request" || scenario === "revise-directory" ? 2 : 1,
    );
    assert.ok(JSON.stringify(reviews[0]).includes(contract));
    assert.ok(JSON.stringify(reviews[0]).includes(privateMarker));
    assert.equal(JSON.stringify(cloud).includes(privateMarker), false);
    assert.equal(JSON.stringify(cloud).includes("private.txt"), false);
    assert.equal(JSON.stringify(cloud).includes(project), false);
    assert.ok(
      requests.every((r) => r.model === "local" || r.model === "cloud"),
    );
    if (scenario === "withhold") {
      assert.ok(
        events.some(
          (e) =>
            e.type === "agent_status" &&
            e.event === "edge_cloud_collaboration" &&
            e.detail?.withheld === 1,
        ),
      );
      assert.equal(cloud.length, 0);
      await assert.rejects(readFile(join(project, "answer.txt")), {
        code: "ENOENT",
      });
    } else {
      assert.ok(JSON.stringify(cloud).includes(contract));
      if (scenario === "request")
        assert.ok(JSON.stringify(cloud).includes("public constant: 17"));
      assert.equal(
        await readFile(
          join(
            project,
            scenario === "revise-directory" ? "app/main.txt" : "answer.txt",
          ),
          "utf8",
        ),
        scenario === "conflict"
          ? "external edit"
          : scenario === "revise-directory"
            ? "revised"
            : "done",
      );
      if (scenario === "revise-directory")
        assert.equal(
          await readFile(join(project, "app/notes.txt"), "utf8"),
          "extra",
        );
      if (scenario === "dependency")
        assert.equal(
          await readFile(join(project, "next.txt"), "utf8"),
          "second",
        );
      const started = events.find(
        (e) =>
          e.type === "agent_status" &&
          e.event === "subagent_started" &&
          e.detail?.subagentType === "cloud",
      );
      assert.ok(
        started?.type === "agent_status" &&
          typeof started.detail?.subagentId === "string",
      );
      const storage = createAgentProjectSessionStorage({
        projectRoot: project,
        pilotHome: home,
        sessionId: sessionKey,
      });
      const transcript = await readFile(
        storage.subagentTranscriptPath(started.detail.subagentId),
        "utf8",
      );
      assert.ok(transcript.includes("write_file"));
    }
    if (scenario === "accept") {
      const status = events.flatMap((e) =>
        e.type === "agent_status" && e.event === "edge_cloud_collaboration"
          ? [e.detail!]
          : [],
      );
      const cards = status.map(
        (s) =>
          s.task as
            | import("../../src/agent/collaboration/presentation.js").CollaborationTaskView
            | undefined,
      );
      assert.equal(status[0].coordinator, "test/local");
      assert.equal(cards[0], undefined);
      assert.ok(cards.some((view) => view?.state === "review"));
      const delivered = cards.at(-1)!;
      assert.equal(delivered.state, "accepted");
      assert.deepEqual(delivered.files, ["answer.txt"]);
      assert.deepEqual(delivered.readMaterials, ["public.txt"]);
      assert.equal(JSON.stringify(status).includes(privateMarker), false);
      const history = await gateway.gateway.readSessionMessages({
        projectKey: project,
        sessionKey,
      });
      const historyCards = history.messages
        .map(
          (m) => m.payload as { event?: string; detail?: unknown } | undefined,
        )
        .filter((p) => p?.event === "edge_cloud_collaboration");
      assert.deepEqual(
        historyCards.map((p) => p!.detail),
        [status[0], status.at(-1)],
      );
      for await (const event of gateway.gateway.submitTurn({
        projectKey: project,
        sessionKey: "web:manual",
        channelKey: "web",
        modelSelection: { mode: "model", provider: "test", model: "ordinary" },
        message: "hello",
      })) {
        assert.ok(
          event.type !== "agent_status" ||
            event.event !== "edge_cloud_collaboration",
        );
      }
      assert.ok(requests.some((r) => r.model === "ordinary"));
      const configPath = join(home, "pilotdeck.yaml");
      const settings = await readFile(configPath, "utf8");
      for (const mode of ["off", "savings"] as const) {
        const next =
          mode === "off"
            ? settings.replace(
                "router: { enabled: true",
                "router: { enabled: false",
              )
            : settings.replace(
                "mode: edgeCloud",
                "mode: savings, tokenSaver: { enabled: true, judge: test/local, defaultTier: simple, tiers: { simple: { model: test/ordinary } } }",
              );
        await writeFile(configPath, next);
        await gateway.gateway.reloadConfig!();
        const normalEvents: GatewayEvent[] = [];
        for await (const event of gateway.gateway.submitTurn({
          projectKey: project,
          sessionKey,
          channelKey: "web",
          modelSelection:
            mode === "off"
              ? { mode: "model", provider: "test", model: "ordinary" }
              : { mode: "auto" },
          message: "Normal conversation",
        })) {
          assert.ok(
            event.type !== "agent_status" ||
              event.event !== "edge_cloud_collaboration",
          );
          normalEvents.push(event);
        }
        assert.ok(
          normalEvents.some(
            (e) =>
              e.type === "turn_completed" && e.finishReason === "completed",
          ),
          JSON.stringify(
            normalEvents.filter(
              (e) => e.type === "error" || e.type === "turn_completed",
            ),
          ),
        );
      }
      const mixed = await gateway.gateway.readSessionMessages({
        projectKey: project,
        sessionKey,
      });
      const marked = mixed.messages.filter(
        (m) =>
          (m.payload as { event?: string })?.event ===
          "edge_cloud_collaboration",
      );
      assert.deepEqual(
        new Set(marked.map((m) => m.turnId)),
        new Set([events[0].runId]),
      );
    }
  });
}

test("workers awaiting material free their slots and resume under the normal concurrency limit", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "pilot-material-slots-"));
  const project = join(root, "project"),
    home = join(root, "home");
  const record = join(home, "projects", createProjectId(project));
  await mkdir(project);
  await mkdir(record, { recursive: true });
  await mkdir(join(home, "skills"));
  await writeFile(join(record, ".cwd"), project);
  await seedLegacyCollaboration(record, "web:slots");
  await writeFile(
    join(home, "pilotdeck.yaml"),
    `schemaVersion: 1
agent: { model: test/local }
memory: { enabled: false }
router: { enabled: true, mode: edgeCloud, edgeCloud: { local: test/local, cloud: test/cloud } }
model:
  providers:
    test: { protocol: openai, url: "https://example.test/v1", apiKey: test-key, models: { local: {}, cloud: {} } }
`,
  );
  const blocked = new Set<string>(),
    resumed = new Set<string>();
  let fifthRan = false;
  const app = createLocalGateway({
    projectRoot: project,
    pilotHome: home,
    builtinSkillsRoot: join(home, "skills"),
    env: {
      ...process.env,
      PILOT_HOME: home,
      PILOTDECK_CONFIG_PATH: join(home, "pilotdeck.yaml"),
      PILOT_AGENT_MODEL: undefined,
    },
    __testModelFactory: (snapshot) => ({
      ...createModelRuntime(snapshot.config.model),
      async *stream(
        r: CanonicalModelRequest,
      ): AsyncIterable<CanonicalModelEvent> {
        const results = r.messages.flatMap((m) =>
          m.content.filter((b) => b.type === "tool_result"),
        );
        const has = (id: string) => results.some((b) => b.toolCallId === id);
        let next: CanonicalToolCall | undefined;
        if (r.systemPrompt?.includes("executing worker")) {
          const key = /worker-\d/.exec(JSON.stringify(r.messages))![0];
          if (key === "worker-4") fifthRan = true;
          else if (!has("ask")) {
            blocked.add(key);
            next = call("ask", "request_material", {
              reason: "Need a public fixture.",
            });
          } else resumed.add(key);
        } else {
          const keys = Array.from({ length: 5 }, (_, i) => "worker-" + i);
          const dispatch = keys.find((key) => !has(key));
          if (dispatch)
            next = call(dispatch, "agent", {
              key: dispatch,
              description: dispatch,
              prompt: dispatch,
              subagent_type: "local",
              outputs: [],
            });
          else {
            const wait = results
              .filter((b) => b.toolCallId.startsWith("wait"))
              .at(-1);
            const rows: { key: string; status: string }[] =
              wait?.content[0]?.type === "text"
                ? JSON.parse(wait.content[0].text)
                : [];
            const question = rows.find(
              (row) =>
                row.status === "needs_material" && !has("answer-" + row.key),
            );
            const proposal = rows.find(
              (row) => row.status === "review" && !has("apply-" + row.key),
            );
            if (question && fifthRan)
              next = call("answer-" + question.key, "answer_material", {
                key: question.key,
                reply: "public",
              });
            else if (proposal)
              next = call("apply-" + proposal.key, "accept_task", {
                key: proposal.key,
              });
            else if (!keys.every((key) => has("apply-" + key))) {
              if (!fifthRan)
                await new Promise((resolve) => setTimeout(resolve, 10));
              next = call("wait" + results.length, "wait_tasks");
            }
          }
        }
        yield { type: "message_start", role: "assistant" };
        if (next) {
          yield { type: "tool_call_start", id: next.id, name: next.name };
          yield { type: "tool_call_end", toolCall: next };
        } else yield { type: "text_delta", text: "Finished." };
        yield {
          type: "message_end",
          finishReason: next ? "tool_call" : "stop",
        };
      },
    }),
  });
  t.after(async () => {
    app.dispose();
    await rm(root, { recursive: true, force: true, maxRetries: 8 });
  });
  let finish: string | undefined;
  for await (const event of app.gateway.submitTurn({
    sessionKey: "web:slots",
    projectKey: project,
    channelKey: "web",
    mode: "bypassPermissions",
    modelSelection: { mode: "auto" },
    message: "Run independent tasks",
    maxTurns: 50,
  }))
    if (event.type === "turn_completed") finish = event.finishReason;
  assert.equal(finish, "completed");
  assert.ok(fifthRan);
  assert.equal(blocked.size, 4);
  assert.deepEqual(resumed, blocked);
});

test("reviewed image excludes original metadata and reserved project paths are rejected", async () => {
  const png = await sharp({
    create: { width: 16, height: 16, channels: 3, background: "red" },
  })
    .withMetadata({ orientation: 1 })
    .png()
    .toBuffer();
  assert.ok((await sharp(png).metadata()).exif);
  const material = await prepareMaterial("sample.png", png);
  assert.equal(materialBlock(material.bytes).type, "image");
  assert.equal((await sharp(material.bytes).metadata()).exif, undefined);
  for (const path of [
    "../other",
    "a/.pilotdeck/z",
    "test/COM1.txt",
    "/absolute",
  ])
    assert.throws(() => relativeName(path));
});

test(
  "isolated checks read released files and cannot read a neighboring fixture",
  { skip: !hasIsolatedCommands },
  async (t) => {
    const dir = await mkdtemp(join(tmpdir(), "pilotdeck-check-fixture-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const neighbor = join(dir, "other.txt");
    await writeFile(neighbor, "neighbor");
    const files = new Map([["seen.txt", Buffer.from("available")], ["check.cjs", Buffer.from(
      `const fs = require("node:fs"); process.stdout.write(fs.readFileSync("seen.txt")); require("node:assert/strict").throws(() => fs.readFileSync(${JSON.stringify(neighbor)}), {code: /^(EACCES|EPERM|ENOENT)$/});`
    )]]);
    assert.match(
      (
        await runIsolatedCommand(
          files,
          "node check.cjs",
        )
      ).log,
      /^Exit 0\navailable/,
    );
  },
);

test(
  "commands stage only declared files after successful execution",
  { skip: !hasIsolatedCommands },
  async () => {
    const check = await runIsolatedCommand(
      new Map([["generate.cjs", Buffer.from("const fs=require('fs');fs.writeFileSync('module.txt','staged');fs.writeFileSync('temp.txt','scratch');")]]),
      "node generate.cjs",
      undefined,
      ["module.txt"],
    );
    assert.ok(check.passed);
    assert.deepEqual([...check.outputs.keys()], ["module.txt"]);
    assert.equal(check.outputs.get("module.txt")?.toString(), "staged");
    const failure = await runIsolatedCommand(
      new Map(),
      "echo discard > module.txt && exit 2",
      undefined,
      ["module.txt"],
    );
    assert.equal(failure.passed, false);
    assert.equal(failure.outputs.size, 0);
  },
);

test("interrupted publication restores remaining verified files and rejects stale proposals", async (t) => {
  const { CollaborationJournal } = await import(
    "../../src/agent/collaboration/journal.js"
  );
  const { digest, sandboxRoot, putFile } = await import(
    "../../src/agent/collaboration/workspace.js"
  );
  const { randomUUID } = await import("node:crypto");
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-proposal-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const id = randomUUID(),
    path = join(root, "journal.json"),
    workspace = join(await sandboxRoot(root, id), "workspace");
  await mkdir(workspace);
  await putFile(workspace, "a.txt", "A");
  await putFile(workspace, "b.txt", "B");
  const record = {
    id,
    key: "draft",
    role: "cloud" as const,
    description: "draft",
    state: "publishing" as const,
    turn: "old",
    providerModel: "example/model",
    outputs: ["a.txt", "b.txt"],
    baseline: { "a.txt": null, "b.txt": null },
    generated: { "a.txt": digest("A"), "b.txt": digest("B") },
    materials: {},
    depends: [],
    report: "done",
    releases: [],
    assignmentDigest: digest("assignment"),
  };
  await new CollaborationJournal(path).store(record);
  await putFile(root, "a.txt", "A");
  const next = new CollaborationJournal(path);
  await next.load();
  const restored = await next.restore(root, id, "new");
  assert.deepEqual([...restored.generated.keys()], ["b.txt"]);
  await putFile(root, "b.txt", "user change");
  await assert.rejects(next.restore(root, id, "new"), /Project changed/);
  await putFile(workspace, "b.txt", "different stage");
  await assert.rejects(next.restore(root, id, "new"), /no longer matches/);
});

test(
  "macOS worker checks cannot connect to a host loopback service",
  { skip: process.platform !== "darwin" || !hasIsolatedCommands },
  async (t) => {
    const { createServer } = await import("node:http");
    let received = false;
    const server = createServer((_req, res) => {
      received = true;
      res.end("host");
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    t.after(
      () => new Promise<void>((resolve) => server.close(() => resolve())),
    );
    const addr = server.address();
    assert.ok(addr && typeof addr !== "string");
    const files = new Map([
      [
        "check.cjs",
        Buffer.from(
          `require("node:http").get("http://127.0.0.1:${addr.port}/", r=>{r.resume();process.exitCode=1}).on("error",()=>console.log("blocked"));`,
        ),
      ],
    ]);
    const result = await runIsolatedCommand(files, '"$NODE" check.cjs');
    assert.equal(result.log.trim(), "Exit 0\nblocked");
    assert.equal(received, false);
  },
);

test("partial work recovers with its checked inputs, undelivered update and original output scope", async (t) => {
  const { CollaborationJournal } = await import(
    "../../src/agent/collaboration/journal.js"
  );
  const { digest, sandboxRoot, putFile } = await import(
    "../../src/agent/collaboration/workspace.js"
  );
  const { randomUUID } = await import("node:crypto");
  const project = await mkdtemp(join(tmpdir(), "pilot-resume-"));
  t.after(() => rm(project, { recursive: true, force: true }));
  const id = randomUUID(),
    base = await sandboxRoot(project, id);
  await mkdir(join(base, "inputs"));
  await mkdir(join(base, "workspace"));
  await putFile(join(base, "inputs"), "public.txt", "source");
  await putFile(join(base, "workspace"), "app/part.txt", "partial");
  const journal = new CollaborationJournal(join(project, "journal"));
  await journal.store({
    id,
    turn: "one",
    role: "cloud",
    key: "work",
    description: "public job",
    providerModel: "p/cloud",
    state: "running",
    report: "",
    depends: [],
    materials: { "public.txt": digest("source") },
    baseline: { "app/part.txt": null },
    generated: { "app/part.txt": digest("partial") },
    releases: [],
    assignmentDigest: digest("finish app"),
    outputs: [],
    outputDirectories: ["app"],
    checkpoint: {
      prompt: "finish app",
      notes: [],
      updates: [{ id: "note", text: "add tests", read: false }],
      attempt: 0,
    },
  });
  const disk = new CollaborationJournal(join(project, "journal"));
  await disk.load();
  const restored = await disk.restore(project, id, "two");
  assert.equal(restored.state, "queued");
  assert.equal(restored.generated.get("app/part.txt")?.toString(), "partial");
  assert.equal(restored.approved.get("public.txt")?.toString(), "source");
  assert.deepEqual(restored.outputDirectories, ["app"]);
  assert.equal(restored.updates?.[0].read, false);
  assert.equal(restored.attempt, 1);
  await putFile(join(base, "workspace"), "app/part.txt", "changed");
  await assert.rejects(disk.restore(project, id, "two"), /no longer matches/);
});

test(
  "sandbox command collects newly chosen files only inside the granted directory",
  { skip: !hasIsolatedCommands },
  async () => {
    const result = await runIsolatedCommand(
      new Map([["build.cjs", Buffer.from("const fs=require('fs');fs.mkdirSync('draft/sub',{recursive:true});for (const p of ['draft/a','draft/sub/b','other']) fs.writeFileSync(p, 'test')")]]),
      "node build.cjs",
      undefined,
      [],
      ["draft"],
    );
    assert.equal(result.passed, true);
    assert.deepEqual([...result.outputs.keys()].sort(), [
      "draft/a",
      "draft/sub/b",
    ]);
  },
);

test(
  "an isolated worker can invoke node by name without staging its runtime",
  { skip: !hasIsolatedCommands },
  async () => {
    const result = await runIsolatedCommand(
      new Map([["sum.cjs", Buffer.from("console.log(40+2)\n")]]),
      "node sum.cjs > result.txt",
      undefined,
      [],
      [],
      true,
    );
    assert.equal(result.passed, true, result.log);
    assert.deepEqual([...result.outputs.keys()], ["result.txt"]);
    assert.equal(result.outputs.get("result.txt")?.toString(), "42\n");
  },
);
