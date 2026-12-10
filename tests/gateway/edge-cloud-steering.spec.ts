import { seedLegacyCollaboration } from "./legacyCollaborationFixture.js";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import {
  createModelRuntime,
  type CanonicalModelEvent,
  type CanonicalModelRequest,
  type CanonicalToolCall,
} from "../../src/model/index.js";
import { createProjectId } from "../../src/pilot/index.js";

const sessionKey = "web:steer-test";
const runId = "steered-turn";
const call = (
  id: string,
  name: string,
  input: Record<string, unknown> = {},
): CanonicalToolCall => ({ id, name, input });

for (const change of [
  "local only",
  "continue",
  "active revoke",
  "new attachment",
] as const) {
  test("active collaboration guidance: " + change, async (t) => {
    const root = await realpath(
      await mkdtemp(join(tmpdir(), "collaboration-steer-")),
    );
    const home = join(root, "home"),
      project = join(root, "project");
    const record = join(home, "projects", createProjectId(project));
    const attachment = join(root, "extra.txt");
    await mkdir(project);
    await mkdir(record, { recursive: true });
    await mkdir(join(home, "skills"));
    await writeFile(join(record, ".cwd"), project);
    await seedLegacyCollaboration(record, sessionKey);
    await writeFile(attachment, "new attachment contents");
    await writeFile(
      join(home, "pilotdeck.yaml"),
      `schemaVersion: 1
agent: { model: test/local }
extension: { builtinPluginsEnabled: { windows-skills: false, browser-use: false, funasr: false } }
memory: { enabled: false }
telemetry: { enabled: false }
router: { enabled: true, mode: edgeCloud, edgeCloud: { local: test/local, cloud: test/cloud } }
model:
  providers:
    test: { protocol: openai, url: "https://example.test/v1", apiKey: test-key, models: { local: {}, cloud: {} } }
`,
    );
    const reviews: string[] = [];
    let steered = false,
      received = false,
      cloudCalls = 0;
    const app = createLocalGateway({
      projectRoot: project,
      pilotHome: home,
      builtinSkillsRoot: join(home, "skills"),
      env: {
        ...process.env,
        PILOT_HOME: home,
        PILOT_AGENT_MODEL: undefined,
        PILOTDECK_CONFIG_PATH: join(home, "pilotdeck.yaml"),
      },
      __testModelFactory: (config) => ({
        ...createModelRuntime(config.config.model),
        async complete(req: CanonicalModelRequest) {
          const payload = JSON.stringify(req.messages);
          reviews.push(payload);
          return {
            role: "assistant",
            finishReason: "stop",
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  allow: !payload.includes("From now on, local only."),
                }),
              },
            ],
          };
        },
        async *stream(
          req: CanonicalModelRequest,
        ): AsyncIterable<CanonicalModelEvent> {
          const results = req.messages.flatMap((m) =>
            m.content.filter((b) => b.type === "tool_result"),
          );
          const has = (id: string) => results.some((b) => b.toolCallId === id);
          let next: CanonicalToolCall | undefined;
          if (req.model === "cloud") {
            cloudCalls++;
            if (change === "active revoke" && !steered) {
              steered = true;
              for (const [itemId, message] of [
                ["update", "Please check the result."],
                ["restriction", "From now on, local only."],
              ]) {
                const receipt = await app.gateway.steerTurn({
                  sessionKey,
                  runId,
                  projectKey: project,
                  itemId,
                  message,
                });
                assert.ok(receipt.accepted);
              }
              next = call("list", "list_files");
            }
          } else if (!req.systemPrompt?.includes("executing worker")) {
            const job = (id: string, role: string, depends: string[] = []) =>
              call(id, "agent", {
                key: id,
                description: id,
                prompt: "Return the count of three public examples.",
                subagent_type: role,
                outputs: [],
                depends_on: depends,
              });
            if (change !== "new attachment" && !has("first"))
              next = job("first", "local");
            else if (change !== "new attachment" && !has("second"))
              next = job("second", "cloud", ["first"]);
            else if (!steered && change !== "active revoke") {
              steered = true;
              const res = await app.gateway.steerTurn({
                sessionKey,
                runId,
                projectKey: project,
                itemId: "guidance",
                message:
                  change === "local only"
                    ? "From now on, local only."
                    : change === "continue"
                      ? "Keep the public assignment running."
                      : "Inspect the attached note locally.",
                ...(change === "new attachment"
                  ? {
                      attachments: [
                        {
                          type: "file",
                          path: attachment,
                          name: "extra.txt",
                          metadata: { channelKey: "web" },
                        },
                      ],
                    }
                  : {}),
              });
              assert.ok(res.accepted);
              next = call("tick", "task_status");
            } else if (change === "new attachment") {
              if (!has("read"))
                next = call("read", "read_file", {
                  file_path: "attachments/1-extra.txt",
                });
              else {
                received = results.some(
                  (b) =>
                    b.toolCallId === "read" &&
                    !b.isError &&
                    JSON.stringify(b.content).includes(
                      "new attachment contents",
                    ),
                );
                if (!has("direct")) next = call("direct", "respond_directly");
              }
            } else if (!has("apply-first"))
              next = call("apply-first", "accept_task", { key: "first" });
            else {
              const wait = results
                .filter((b) => b.toolCallId.startsWith("wait"))
                .at(-1);
              const row = wait?.content
                .flatMap((b) => {
                  if (b.type !== "text") return [];
                  try {
                    return JSON.parse(b.text);
                  } catch {
                    return [];
                  }
                })
                .find((r) => r.key === "second");
              if (
                !row ||
                ["queued", "running", "stopping"].includes(row.status)
              )
                next = call("wait" + results.length, "wait_tasks");
              else if (row.status === "review" && !has("apply-second"))
                next = call("apply-second", "accept_task", { key: "second" });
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
    const events = [];
    for await (const event of app.gateway.submitTurn({
      sessionKey,
      runId,
      projectKey: project,
      channelKey: "web",
      mode: "bypassPermissions",
      modelSelection: { mode: "auto" },
      message: "Start a public test task.",
      maxTurns: 20,
    }))
      events.push(event);
    assert.ok(steered);
    assert.ok(
      events.some(
        (e) => e.type === "turn_completed" && e.finishReason === "completed",
      ),
    );
    if (change === "new attachment") {
      assert.ok(
        received,
        "the coordinator must be able to inspect the newly attached note",
      );
      return;
    }
    assert.equal(
      cloudCalls,
      change === "local only" ? 0 : 1,
      "the actual outgoing request must honor applied guidance",
    );
    assert.ok(
      reviews.some((p) =>
        p.includes(
          change !== "continue"
            ? "From now on, local only."
            : "Keep the public assignment running.",
        ),
      ),
      "review must include current guidance",
    );
  });
}
