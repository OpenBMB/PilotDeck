import { strict as assert } from "node:assert";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import {
  createModelRuntime,
  type CanonicalModelRequest,
  type CanonicalModelEvent,
  type CanonicalToolCall,
} from "../../src/model/index.js";
import type { CollaborationTaskView } from "../../src/agent/collaboration/presentation.js";
import { createProjectId } from "../../src/pilot/index.js";

for (const scenario of [
  "mixed",
  "withhold",
  "conflict",
  "supplement",
  "redact",
  "report",
] as const) {
  test("edge-cloud worker workflow: " + scenario, async (t) => {
    const root = await mkdtemp(join(tmpdir(), "pilotdeck-flow-"));
    const home = join(root, "home"),
      project = join(root, "project");
    const record = join(home, "projects", createProjectId(project));
    await mkdir(join(home, "skills"), { recursive: true });
    await mkdir(record, { recursive: true });
    await mkdir(project);
    await writeFile(join(record, ".cwd"), project);
    await writeFile(join(project, "public.txt"), "public contract v1");
    await writeFile(join(project, "local.txt"), "local-only-709");
    const coordinator = scenario === "mixed" ? "dispatcher" : "local";
    await writeFile(
      join(home, "pilotdeck.yaml"),
      `schemaVersion: 1
agent: { model: test/ordinary }
memory: { enabled: false }
telemetry: { enabled: false }
router: { enabled: true, mode: edgeCloud, edgeCloud: { ${scenario === "mixed" ? "coordinator: test/dispatcher, " : ""}local: test/local, cloud: test/cloud } }
model:
  providers:
    test: { protocol: openai, url: "https://example.test/v1", apiKey: fixture, models: { ordinary: {}, dispatcher: {}, local: {}, cloud: {} } }
`,
    );
    const cloud: string[] = [],
      calls: string[] = [];
    const frames = new Map<string, CollaborationTaskView>();
    const errors: string[] = [];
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
      __testModelFactory: (snap) => ({
        ...createModelRuntime(snap.config.model),
        async *stream(
          r: CanonicalModelRequest,
        ): AsyncIterable<CanonicalModelEvent> {
          const system = r.systemPrompt ?? "";
          if (system.includes("trusted dispatcher")) {
            assert.equal(r.model, coordinator);
          } else if (system.includes("executing cloud worker") || system.includes("cloud worker for a report-only task")) {
            assert.equal(r.model, "cloud");
          } else {
            assert.equal(r.model, "local");
          }
          const results = r.messages.flatMap((m) =>
            m.content.filter((b) => b.type === "tool_result"),
          );
          for (const res of results)
            if (res.isError) errors.push(JSON.stringify(res.content));
          const has = (id: string) => results.some((b) => b.toolCallId === id);
          let c: CanonicalToolCall | undefined;
          function call(
            id: string,
            name: string,
            input: Record<string, unknown> = {},
          ) {
            c = { id, name, input };
            calls.push(name);
          }
          if (r.model === "cloud") {
            cloud.push(JSON.stringify(r));
            if (scenario === "report")
              assert.ok(
                !r.tools?.some((tool) =>
                  ["write_file", "run_command"].includes(tool.name),
                ),
              );
            if (!has("read"))
              call("read", "read_file", { file_path: "public.txt" });
            else if (scenario === "supplement" && !has("more"))
              call("more", "request_material", {
                reason: "Please confirm public scale",
              });
            else if (!has("write"))
              call("write", "write_file", {
                file_path: "result.txt",
                content: "verified public result",
              });
          } else if (system.includes("trusted dispatcher")) {
            const tool = r.tools?.find((schema) => schema.name === "agent");
            assert.deepEqual(
              Object.keys(tool?.inputSchema.properties ?? {}).sort(),
              ["prompt", "subagent_type"],
            );
            assert.ok(
              !r.tools?.some((schema) =>
                ["write_file", "bash", "accept_task", "release_cloud"].includes(
                  schema.name,
                ),
              ),
            );
            if (!has("a"))
              call("a", "agent", {
                subagent_type: "cloud",
                prompt: "Implement public result",
              });
            else if (scenario === "mixed" && !has("b"))
              call("b", "agent", {
                subagent_type: "local",
                prompt: "Write local receipt",
              });
            else if (!has("wait")) call("wait", "wait_tasks");
          } else if (system.includes("preparing AND reviewing")) {
            if (scenario === "withhold" && !has("deny"))
              call("deny", "deny_release", { reason: "Only private source" });
            else if (scenario !== "withhold") {
              if (JSON.stringify(r.messages[0]).includes("more material")) {
                if (!has("allow"))
                  call("allow", "release_cloud", {
                    prompt: "Public scale is 3",
                    files: [],
                  });
              } else if (!has("inspect"))
                call("inspect", "read_project_file", {
                  file_path: scenario === "redact" ? "local.txt" : "public.txt",
                });
              else if (scenario === "redact" && !has("sanitize"))
                call("sanitize", "stage_material", {
                  file_path: "public.txt",
                  content: "sanitized contract",
                });
              else if (!has("allow"))
                call("allow", "release_cloud", {
                  prompt: "Build from public contract",
                  delivery: scenario === "report" ? "report" : "files",
                  files: ["public.txt"],
                });
            }
          } else if (system.includes("integration worker")) {
            if (!has("inspect"))
              call("inspect", "read_file", { file_path: "result.txt" });
            else if (!has("merge")) {
              if (scenario === "conflict")
                await writeFile(join(project, "result.txt"), "user edit");
              call("merge", "apply_delivery");
            } else if (scenario === "conflict" && !has("decline"))
              call("decline", "fail_task", {
                reason: "New project file conflicts",
              });
          } else if (system.includes("executing worker in the real project")) {
            if (!has("misrouted"))
              call("misrouted", "write_file", {
                file_path: ".pilotdeck/sandboxes/misrouted.txt",
                content: "draft",
              });
            else if (!has("write"))
              call("write", "write_file", {
                file_path: "receipt.txt",
                content: "local receipt",
              });
          }
          yield { type: "message_start", role: "assistant" };
          if (c) {
            yield { type: "tool_call_start", id: c.id, name: c.name };
            yield { type: "tool_call_end", toolCall: c };
          } else yield { type: "text_delta", text: "Task report." };
          yield { type: "message_end", finishReason: c ? "tool_call" : "stop" };
        },
      }),
    });
    t.after(async () => {
      gateway.dispose();
      await rm(root, { recursive: true, force: true });
    });
    let complete = false;
    for await (const e of gateway.gateway.submitTurn({
      projectKey: project,
      sessionKey: "web:new-flow",
      channelKey: "web",
      mode: "bypassPermissions",
      modelSelection: { mode: "auto" },
      message: "Private local-only-709. Implement a public result.",
    })) {
      if (e.type === "agent_status" && e.event === "edge_cloud_collaboration") {
        assert.equal(e.detail?.workflow, true);
        assert.equal(e.detail?.coordinator, "test/" + coordinator);
        const task = e.detail?.task as CollaborationTaskView | undefined;
        if (task) frames.set(task.id, task);
      }
      if (e.type === "turn_completed")
        complete = e.finishReason === "completed";
    }
    assert.equal(complete, true);
    assert.equal(cloud.join("").includes("local-only-709"), false);
    assert.equal(cloud.join("").includes(project), false);
    const jobs = [...frames.values()];
    const prep = jobs.find((j) => j.phase === "prepare")!;
    assert.equal(prep.dispatchCallId, "a");
    if (scenario === "mixed") {
      const dialog = { projectKey: project, sessionKey: "web:role-selection" };
      assert.ok(gateway.gateway.sessionModelGet && gateway.gateway.sessionModelSet);
      const auto = await gateway.gateway.sessionModelGet(dialog);
      assert.equal(auto.effective.model, "dispatcher");
      const manual = await gateway.gateway.sessionModelSet({
        ...dialog, selection: { mode: "model", provider: "test", model: "ordinary" },
      });
      assert.equal(manual.effective.model, "ordinary");
      const history = await gateway.gateway.readSessionMessages({ projectKey: project, sessionKey: "web:new-flow" });
      const prepRows = history.messages.filter(message =>
        (message.payload as { detail?: { task?: CollaborationTaskView } } | undefined)?.detail?.task?.id === prep.id);
      assert.equal(prepRows.length, 1);
      const snapshot = prepRows[0]!;
      const laterDispatch = history.messages.find(message => message.kind === "tool_use" && message.toolCallId === "b");
      assert.ok(laterDispatch && snapshot.sequence! < laterDispatch.sequence!);
      assert.equal((snapshot.payload as {detail: {task: CollaborationTaskView}}).detail.task.state, prep.state);
    }
    if (scenario === "withhold") {
      assert.equal(prep.decision, "deny");
      assert.equal(cloud.length, 0);
      return;
    }
    const execution = jobs.find((j) => j.phase === "execute")!,
      integration = jobs.find((j) => j.phase === "integrate")!;
    assert.equal(prep.decision, "allow", errors.join("\n"));
    assert.deepEqual(prep.materials, ["public.txt"]);
    assert.deepEqual(prep.files, []);
    if (scenario === "redact")
      assert.ok(cloud.join("").includes("sanitized contract"));
    assert.equal(execution.dispatchCallId, "a");
    assert.deepEqual(execution.parents, [prep.id]);
    if (scenario === "report") {
      assert.equal(execution.state, "accepted");
      assert.equal(integration, undefined);
      await assert.rejects(readFile(join(project, "result.txt")), {
        code: "ENOENT",
      });
      return;
    }
    assert.equal(integration.dispatchCallId, "a");
    assert.deepEqual(integration.parents, [execution.id]);
    assert.equal(
      await readFile(join(project, "result.txt"), "utf8"),
      scenario === "conflict" ? "user edit" : "verified public result",
      JSON.stringify(errors),
    );
    assert.equal(
      integration.state,
      scenario === "conflict" ? "failed" : "accepted",
    );
    if (scenario === "supplement")
      assert.ok(cloud.join("").includes("Public scale is 3"));
    if (scenario === "mixed") {
      await assert.rejects(
        readFile(join(project, ".pilotdeck/sandboxes/misrouted.txt")),
        { code: "ENOENT" },
      );
      assert.ok(errors.some((message) => message.includes("cloud workspaces")));
      assert.equal(
        await readFile(join(project, "receipt.txt"), "utf8"),
        "local receipt",
        JSON.stringify(errors),
      );
    }
    assert.ok(!calls.includes("accept_task"));
  });
}
