import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  readFile,
  readdir,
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
import {
  prepareMaterial,
  materialBlock,
} from "../../src/agent/collaboration/material.js";
import {
  runIsolatedCommand,
  hasIsolatedCommands,
} from "../../src/agent/collaboration/check.js";
import { relativeName } from "../../src/agent/collaboration/workspace.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";

const privateMarker = "private-customer-fixture";
const contract = "public-score-contract";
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
                file_path: "answer.txt",
                content: "done",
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
                outputs: ["answer.txt"],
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
                c = call("accept", "accept_task", { key: "first" });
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
      await rm(root, { recursive: true, force: true });
    });
    const events: GatewayEvent[] = [];
    for await (const event of gateway.gateway.submitTurn({
      projectKey: project,
      sessionKey: "web:collaboration",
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
    assert.equal(reviews.length, scenario === "request" ? 2 : 1);
    assert.ok(JSON.stringify(reviews[0]).includes(contract));
    assert.ok(JSON.stringify(reviews[0]).includes(privateMarker));
    assert.equal(JSON.stringify(cloud).includes(privateMarker), false);
    assert.equal(JSON.stringify(cloud).includes("private.txt"), false);
    assert.equal(JSON.stringify(cloud).includes(project), false);
    assert.ok(
      requests.every((r) => r.model === "local" || r.model === "cloud"),
    );
    if (scenario === "withhold") {
      assert.equal(cloud.length, 0);
      await assert.rejects(readFile(join(project, "answer.txt")), {
        code: "ENOENT",
      });
    } else {
      assert.ok(JSON.stringify(cloud).includes(contract));
      if (scenario === "request")
        assert.ok(JSON.stringify(cloud).includes("public constant: 17"));
      assert.equal(
        await readFile(join(project, "answer.txt"), "utf8"),
        scenario === "conflict" ? "external edit" : "done",
      );
      if (scenario === "dependency")
        assert.equal(
          await readFile(join(project, "next.txt"), "utf8"),
          "second",
        );
      const [child] = await readdir(
        join(record, "chats", "web:collaboration", "subagents"),
      );
      const transcript = await readFile(
        join(record, "chats", "web:collaboration", "subagents", child!),
        "utf8",
      );
      assert.ok(transcript.includes("write_file"));
    }
    if (scenario === "accept") {
      for await (const _ of gateway.gateway.submitTurn({
        projectKey: project,
        sessionKey: "web:manual",
        channelKey: "web",
        modelSelection: { mode: "model", provider: "test", model: "ordinary" },
        message: "hello",
      })) {
        /* drain */
      }
      assert.ok(requests.some((r) => r.model === "ordinary"));
    }
  });
}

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
    const files = new Map([["seen.txt", Buffer.from("available")]]);
    assert.match(
      (
        await runIsolatedCommand(
          files,
          `cat seen.txt && ! cat "${neighbor}" 2>/dev/null`,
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
      new Map(),
      "echo staged > module.txt && echo scratch > temp.txt",
      undefined,
      ["module.txt"],
    );
    assert.ok(check.passed);
    assert.deepEqual([...check.outputs.keys()], ["module.txt"]);
    assert.equal(check.outputs.get("module.txt")?.toString(), "staged\n");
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
