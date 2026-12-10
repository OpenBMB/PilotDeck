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
import { isolatedCommandsAvailable } from "../../src/agent/collaboration/check.js";
import { createProjectId } from "../../src/pilot/index.js";

const hasIsolatedCommands = await isolatedCommandsAvailable();

for (const scenario of [
  "mixed",
  "withhold",
  "conflict",
  "supplement",
  "redact",
  "report",
  "empty-report",
  "sandbox-only",
  "question",
  "commands",
  "parallel-question",
  "revision",
  "alias-update",
  "alias-conflict",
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
    const aliased =
      scenario === "alias-update" || scenario === "alias-conflict";
    const conflicting =
      scenario === "conflict" || scenario === "alias-conflict";
    const destination = aliased ? "prototype/original.txt" : "result.txt";
    if (aliased) {
      await mkdir(join(project, "prototype"));
      await writeFile(join(project, destination), "original public text");
    }
    let releaseSlow!: () => void;
    const slowWorker = new Promise<void>((resolve) => {
      releaseSlow = resolve;
    });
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
        async complete(r) {
          assert.equal(r.model, "local");
          return {
            role: "assistant",
            content: [{ type: "text", text: '{"allow":true}' }],
            finishReason: "stop",
          };
        },
        async *stream(
          r: CanonicalModelRequest,
        ): AsyncIterable<CanonicalModelEvent> {
          const system = r.systemPrompt ?? "";
          if (system.includes("trusted dispatcher")) {
            assert.equal(r.model, coordinator);
          } else if (
            system.includes("executing cloud worker") ||
            system.includes("cloud worker for a report-only task")
          ) {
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
          const result = (id: string) => {
            const value = results.find((b) => b.toolCallId === id)?.content[0];
            return value?.type === "text" ? JSON.parse(value.text) : undefined;
          };
          const reports = results
            .filter((b) => b.toolCallId.startsWith("wait"))
            .flatMap((b) => {
              const body = b.content[0];
              return body?.type === "text" ? JSON.parse(body.text) : [];
            });
          if (r.model === "cloud") {
            cloud.push(JSON.stringify(r));
            if (scenario === "report")
              assert.ok(
                !r.tools?.some((tool) =>
                  ["write_file", "run_command"].includes(tool.name),
                ),
              );
            if (scenario === "empty-report") {
              assert.ok(!r.tools?.some((tool) => tool.name === "write_file"));
            } else if (!has("read"))
              call("read", "read_file", { file_path: "public.txt" });
            else if (
              ["supplement", "question", "parallel-question"].includes(
                scenario,
              ) &&
              !has("more")
            )
              call("more", "request_material", {
                reason: "Please confirm public scale",
              });
            else if (scenario === "commands" && !has("create-scratch"))
              call("create-scratch", "write_file", {
                file_path: "scratch.txt",
                content: "working",
              });
            else if (scenario === "commands" && !has("rename"))
              hasIsolatedCommands
                ? call("rename", "run_command", {
                    command: 'node -e "const f=require(\'fs\');f.renameSync(\'scratch.txt\',\'renamed.txt\');f.unlinkSync(\'public.txt\')"',
                  })
                : call("rename", "rename_file", {
                    source: "scratch.txt",
                    target: "renamed.txt",
                  });
            else if (
              scenario === "commands" &&
              !hasIsolatedCommands &&
              !has("remove-input")
            )
              call("remove-input", "remove_file", { file_path: "public.txt" });
            else if (scenario === "commands" && !has("cleanup"))
              call("cleanup", "remove_file", { file_path: "renamed.txt" });
            else if (scenario !== "report" && !has("write"))
              call("write", "write_file", {
                file_path: "sandbox-output.txt",
                content: scenario === "revision" && !JSON.stringify(r.messages[0]).includes("Check the result in the same sandbox")
                  ? "first sandbox version" : "verified public result",
              });
          } else if (system.includes("trusted dispatcher")) {
            const tool = r.tools?.find((schema) => schema.name === "agent");
            assert.deepEqual(
              Object.keys(tool?.inputSchema.properties ?? {}).sort(),
              ["delivery", "prompt", "sandbox", "subagent_type"],
            );
            assert.ok(
              !r.tools?.some((schema) =>
                ["write_file", "bash", "accept_task", "release_cloud"].includes(
                  schema.name,
                ),
              ),
            );
            const prep = result("a")?.id,
              cloudId = result("cloud")?.id,
              extra = result("extra")?.id;
            const lastCloud = result("revision")?.id ?? cloudId;
            const completed = (id: string) =>
              reports.some((v) => v.id === id && v.status === "completed");
            const question = reports.some(
              (v) => v.id === cloudId && v.status === "needs_material",
            );
            if (scenario === "empty-report") {
              if (!cloudId)
                call("cloud", "agent", {
                  subagent_type: "cloud",
                  prompt: "Calculate a public total",
                });
              else if (!completed(cloudId))
                call("wait" + results.length, "wait_tasks");
              else if (!has("copy-empty")) {
                assert.match(
                  reports.find((v) => v.id === cloudId).summary,
                  /no output files/,
                );
                call("copy-empty", "agent", {
                  subagent_type: "local",
                  sandbox: cloudId,
                  prompt: "Copy the results",
                });
              }
            } else if (!has("a"))
              call("a", "agent", {
                subagent_type: "local",
                sandbox: "new",
                prompt: "Prepare a safe workspace",
              });
            else if (
              ["mixed", "parallel-question"].includes(scenario) &&
              !has("b")
            )
              call("b", "agent", {
                subagent_type: "local",
                prompt: "Write local receipt",
              });
            else if (completed(prep) && !has("cloud"))
              call("cloud", "agent", { subagent_type: "cloud", sandbox: prep });
            else if (
              scenario === "report" &&
              completed(cloudId) &&
              !has("copy-inputs")
            )
              call("copy-inputs", "agent", {
                subagent_type: "local",
                sandbox: cloudId,
                prompt: "Collect cloud output files",
              });
            else if (question && scenario === "supplement" && !has("extra"))
              call("extra", "agent", {
                subagent_type: "local",
                sandbox: cloudId,
                prompt: "Prepare more material",
              });
            else if (extra && completed(extra) && !has("resume"))
              call("resume", "agent", {
                subagent_type: "cloud",
                sandbox: extra,
              });
            else if (
              question &&
              ["question", "parallel-question"].includes(scenario) &&
              !has("reply")
            ) {
              if (scenario === "parallel-question") {
                assert.ok(!completed(result("b")?.id));
                releaseSlow();
              }
              call("reply", "answer_worker", {
                key: cloudId,
                reply: "Use public scale 3",
              });
            } else if (
              scenario === "revision" &&
              completed(cloudId) &&
              !has("revision")
            )
              call("revision", "agent", {
                subagent_type: "cloud",
                sandbox: cloudId,
                prompt: "Check the result in the same sandbox",
              });
            else if (
              completed(lastCloud) &&
              !["report", "sandbox-only"].includes(scenario) &&
              !has("integrate")
            )
              call("integrate", "agent", {
                subagent_type: "local",
                sandbox: lastCloud,
                prompt: "Check and deliver to result.txt",
              });
            else if (
              !reports.some(
                (v) =>
                  v.status === "failed" ||
                  v.id === result("integrate")?.id ||
                  (v.id === cloudId &&
                    completed(cloudId) &&
                    ["report", "sandbox-only"].includes(scenario)),
              )
            )
              call("wait" + results.length, "wait_tasks");
          } else if (system.includes("preparing AND reviewing")) {
            const extra = JSON.stringify(r.messages[0]).includes(
              "Prepare more material",
            );
            if (scenario === "withhold" && !has("deny"))
              call("deny", "deny_release", { reason: "Only private source" });
            else if (scenario !== "withhold" && !extra && !has("inspect"))
              call("inspect", "read_project_file", {
                file_path: aliased
                  ? destination
                  : scenario === "redact"
                    ? "local.txt"
                    : "public.txt",
                ...(aliased ? { release_as: "public.txt" } : {}),
              });
            else if (scenario !== "withhold" && !has("material"))
              call(
                "material",
                "write_material",
                extra
                  ? { file_path: "scale.txt", content: "3" }
                  : scenario === "redact"
                    ? { file_path: "public.txt", content: "sanitized contract" }
                    : { file_path: "public.txt", source: "public.txt" },
              );
            else if (scenario !== "withhold" && !has("allow"))
              call("allow", "finish_preparation", {
                prompt: extra
                  ? "Public scale is 3"
                  : "Build from public contract",
                delivery: scenario === "report" ? "report" : "files",
              });
          } else if (system.includes("integration worker")) {
            if (!has("inspect"))
              call("inspect", "read_file", { file_path: "sandbox-output.txt" });
            else if (!has("merge")) {
              if (conflicting)
                await writeFile(join(project, destination), "user edit");
              call("merge", "copy_to_project", {
                files: [{ source: "sandbox-output.txt", target: destination }],
              });
            } else if (conflicting && !has("decline"))
              call("decline", "fail_task", {
                reason: "New project file conflicts",
              });
          } else if (system.includes("executing worker in the real project")) {
            if (scenario === "parallel-question") await slowWorker;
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
      await rm(root, { recursive: true, force: true, maxRetries: 8 });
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
    if (scenario === "empty-report") {
      assert.ok(
        errors.some((message) =>
          message.includes("no sandbox files to integrate"),
        ),
      );
      assert.deepEqual(
        jobs.map((job) => [job.phase, job.state]),
        [["execute", "accepted"]],
      );
      return;
    }
    const prep = jobs.find((j) => j.phase === "prepare")!;
    assert.equal(prep.dispatchCallId, "a");
    if (scenario === "mixed") {
      const dialog = { projectKey: project, sessionKey: "web:role-selection" };
      assert.ok(
        gateway.gateway.sessionModelGet && gateway.gateway.sessionModelSet,
      );
      const auto = await gateway.gateway.sessionModelGet(dialog);
      assert.equal(auto.effective.model, "dispatcher");
      const manual = await gateway.gateway.sessionModelSet({
        ...dialog,
        selection: { mode: "model", provider: "test", model: "ordinary" },
      });
      assert.equal(manual.effective.model, "ordinary");
      const history = await gateway.gateway.readSessionMessages({
        projectKey: project,
        sessionKey: "web:new-flow",
      });
      const prepRows = history.messages.filter(
        (message) =>
          (
            message.payload as
              | { detail?: { task?: CollaborationTaskView } }
              | undefined
          )?.detail?.task?.id === prep.id,
      );
      assert.equal(prepRows.length, 1);
      const snapshot = prepRows[0]!;
      const laterDispatch = history.messages.find(
        (message) => message.kind === "tool_use" && message.toolCallId === "b",
      );
      assert.ok(laterDispatch && snapshot.sequence! < laterDispatch.sequence!);
      assert.equal(
        (snapshot.payload as { detail: { task: CollaborationTaskView } }).detail
          .task.state,
        prep.state,
      );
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
    assert.equal(execution.dispatchCallId, "cloud");
    assert.deepEqual(execution.parents, [prep.id]);
    if (["report", "sandbox-only"].includes(scenario)) {
      if (scenario === "report")
        assert.ok(
          errors.some((message) =>
            message.includes("no sandbox files to integrate"),
          ),
        );
      assert.equal(execution.state, "accepted");
      assert.equal(integration, undefined);
      await assert.rejects(readFile(join(project, "result.txt")), {
        code: "ENOENT",
      });
      return;
    }
    assert.equal(integration.dispatchCallId, "integrate");
    if (scenario === "revision") {
      const revision = jobs.find((j) => j.dispatchCallId === "revision")!;
      assert.deepEqual(revision.parents, [execution.id]);
      assert.deepEqual(integration.parents, [revision.id]);
      const preview = (subagentId: string, source: "material" | "sandbox", path: string) =>
        gateway.gateway.readWorkerFile({ projectKey: project, sessionKey: "web:new-flow", subagentId, source, path });
      assert.deepEqual(await preview(execution.id, "sandbox", "sandbox-output.txt"), { base64: Buffer.from("first sandbox version").toString("base64") });
      assert.deepEqual(await preview(revision.id, "sandbox", "sandbox-output.txt"), { base64: Buffer.from("verified public result").toString("base64") });
      assert.deepEqual(await preview(execution.id, "material", "public.txt"), { base64: Buffer.from("public contract v1").toString("base64") });
      assert.equal(await preview(execution.id, "material", "local.txt"), null);
      assert.equal(await preview(integration.id, "sandbox", "sandbox-output.txt"), null);
    } else assert.deepEqual(integration.parents, [execution.id]);
    assert.equal(
      await readFile(join(project, destination), "utf8"),
      conflicting ? "user edit" : "verified public result",
      JSON.stringify(errors),
    );
    assert.equal(integration.state, conflicting ? "failed" : "accepted");
    if (scenario === "supplement")
      assert.ok(cloud.join("").includes("Public scale is 3"));
    if (scenario === "commands") {
      assert.deepEqual(execution.files, ["sandbox-output.txt"]);
      assert.deepEqual(integration.files, ["result.txt"]);
      for (const name of [
        "scratch.txt",
        "renamed.txt",
        "public.txt",
        "task.json",
        "inputs",
      ]) {
        await assert.rejects(
          readFile(join(project, ".pilotdeck", "sandboxes", prep.id, name)),
          { code: "ENOENT" },
        );
      }
      assert.equal(
        await readFile(join(project, "public.txt"), "utf8"),
        "public contract v1",
      );
    }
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
