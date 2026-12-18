import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime, type CanonicalModelEvent } from "../../src/model/index.js";
import type { GatewayEvent, GatewayMode } from "../../src/gateway/protocol/types.js";
import { readPermissionSettings, writePermissionSettings } from "../../src/permission/settings.js";

test("local gateway routes a single review, preserves personal rules and falls back to a live human decision", { timeout: 45000 }, async t => {
  const home = await mkdtemp(join(tmpdir(), "pd-approval-"));
  const configPath = join(home, "pilotdeck.yaml");
  const env = { PATH: process.env.PATH, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath };
  const calls: Array<{ model: string; messages: unknown[]; tools?: unknown[]; response_format?: { type: string } }> = [];
  let answer = '{"decision":"allow","reason":""}';
  const server = createServer(async (request, response) => {
    let data = "";
    for await (const part of request) data += part;
    calls.push(JSON.parse(data));
    if (answer === "timeout") return;
    if (answer === "unavailable") {
      response.writeHead(503);
      response.end();
      return;
    }
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: answer }, finish_reason: "stop" }],
      usage: { prompt_tokens: 100, completion_tokens: 8 } }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const configure = (model?: string) => writeFile(configPath, `schemaVersion: 1
agent: { model: fixture/main }
model:
  providers:
    fixture:
      protocol: openai
      url: http://127.0.0.1:${address.port}/v1
      apiKey: fixture-only
      models: { main: {}, selected: {}, fast: {} }
runtime: { python: { enabled: false } }
extension:
  builtinPluginsEnabled: { windows-skills: false, browser-use: false, funasr: false }
telemetry: { enabled: false }
${model === undefined ? "" : "approval: { model: '" + model + "' }"}
`);
  await configure();
  const sessionKey = "web:review";
  let seq = 0;
  let file = "";
  const local = createLocalGateway({ pilotHome: home, projectRoot: home, builtinSkillsRoot: join(home, "skills"), env,
    __testModelFactory(snapshot) {
      const runtime = createModelRuntime(snapshot.config.model);
      return { ...runtime,
        async *stream(request): AsyncIterable<CanonicalModelEvent> {
          yield { type: "message_start", role: "assistant" };
          if (!request.messages.at(-1)?.content.some(block => block.type === "tool_result")) {
            const call = { id: "write-" + seq, name: "write_file", input: { file_path: file, content: "PRIVATE FILE BODY" } };
            yield { type: "tool_call_start", id: call.id, name: call.name };
            yield { type: "tool_call_end", toolCall: call };
            yield { type: "message_end", finishReason: "tool_call" };
          } else {
            yield { type: "text_delta", text: "Done" };
            yield { type: "message_end", finishReason: "stop" };
          }
        },
        async complete(request, options) {
          if (request.metadata?.purpose === "permission_review") return runtime.complete(request, options);
          return { role: "assistant", content: [{ type: "text", text: '{"title":"Fixture"}' }], finishReason: "stop" };
        },
      };
    },
  });
  t.after(async () => {
    await local.gateway.closeSession({ sessionKey });
    local.dispose();
    await rm(home, { recursive: true, force: true, maxRetries: 15, retryDelay: 100 });
  });
  const catalog = await local.gateway.getPermissionCatalog?.(home);
  assert.ok(catalog);
  for (const name of ['bash', 'terminal', 'write_file', 'edit_notebook', 'task_stop']) {
    assert.ok(catalog.tools.includes(name), name);
  }
  assert.equal(catalog.tools.includes('save_generated_video'), false, "disabled video tools are absent");
  assert.deepEqual(catalog.agents.sort(), ['explore', 'general-purpose', 'plan', 'verify']);
  assert.deepEqual(catalog.suggestions, { bash: [], terminal: [], domains: [] });
  const inactive = join(home, "not-opened");
  await local.gateway.getPermissionCatalog?.(inactive);
  assert.equal(existsSync(inactive), false);
  const turn = async (options: { mode?: GatewayMode; allow?: boolean; saveRules?: boolean; canPrompt?: boolean; file?: string } = {}) => {
    seq++;
    file = options.file ?? "note-" + seq + ".txt";
    const events: GatewayEvent[] = [];
    const before = calls.length;
    for await (const event of local.gateway.submitTurn({
      projectKey: home, sessionKey, channelKey: "web", message: "Create " + file,
      mode: options.mode, canPrompt: options.canPrompt, modelSelection: { mode: "model", provider: "fixture", model: "selected" },
    })) {
      events.push(event);
      if (event.type === "permission_request") {
        assert.equal(existsSync(join(home, file)), false, "must wait before executing");
        if (options.saveRules) assert.deepEqual(event.proposedRules, ["write_file:" + join(home, file)]);
        assert.deepEqual(await local.gateway.permissionDecide({ sessionKey, requestId: event.requestId,
          decision: options.allow ? "allow" : "deny", saveRules: options.saveRules }), { delivered: true });
      }
    }
    assert.deepEqual(events.filter(event => event.type === "error"), []);
    const finished = events.filter(event => event.type === "tool_call_finished");
    assert.equal(finished.length, 1);
    const result = finished[0]!;
    const prompts = events.filter(event => event.type === "permission_request");
    if (result.ok) assert.equal(await readFile(join(home, file), "utf8"), "PRIVATE FILE BODY");
    else assert.equal(existsSync(join(home, file)), false);
    return [result.ok, !!result.autoApproved, calls.length - before, prompts.length, prompts[0]?.reviewReason ?? "-"];
  };

  writePermissionSettings({ mode: "autoReview" }, env);
  assert.deepEqual(await turn(), [true, true, 1, 0, "-"]);
  assert.equal(calls[0]?.model, "selected");
  assert.equal(calls[0]?.response_format?.type, "json_schema");
  assert.deepEqual(calls[0]?.tools?.map(t => (t as { function: { name: string } }).function.name),
    ["file_stat", "read_file", "glob", "grep"]);
  assert.equal(calls[0]?.messages.length, 4);
  assert.doesNotMatch(JSON.stringify(calls[0]), /PRIVATE FILE BODY|fixture-only/);
  assert.match(JSON.stringify(calls[0]), /Create note-1.txt/);
  await configure("fixture/fast");
  assert.deepEqual(await turn(), [true, true, 1, 0, "-"]);
  assert.equal(calls.at(-1)?.model, "fast");
  assert.match(JSON.stringify(calls.at(-1)), /Create note-1.txt/);
  answer = '{"decision":"deny","reason":"Contradicts user request."}';
  assert.deepEqual(await turn(), [false, false, 1, 0, "-"]);
  answer = '{"decision":"uncertain","reason":"Cannot determine overwrite effects."}';
  assert.deepEqual(await turn(), [false, false, 1, 1, "uncertain"]);
  answer = 'bad json';
  assert.deepEqual(await turn({ allow: true }), [true, false, 1, 1, "invalid"]);
  answer = "unavailable";
  assert.deepEqual(await turn(), [false, false, 1, 1, "unavailable"]);
  answer = "timeout";
  const start = Date.now();
  assert.deepEqual(await turn(), [false, false, 1, 1, "timeout"]);
  assert.ok(Date.now() - start < 12000, "approval must not wait for the full model timeout");
  await configure("fixture/missing");
  assert.deepEqual(await turn(), [false, false, 0, 1, "unavailable"]);
  await configure("inherit");
  answer = '{"decision":"allow","reason":""}';
  assert.deepEqual(await turn({ file: ".env" }), [true, true, 1, 0, "-"]);
  assert.doesNotMatch(JSON.stringify(calls.at(-1)), /PRIVATE FILE BODY/);
  assert.deepEqual(await turn({ file: "api_key=example.txt" }), [false, false, 0, 1, "manual"]);
  assert.deepEqual(await turn({ mode: "default" }), [false, false, 0, 1, "-"]);
  assert.deepEqual(await turn({ mode: "autoReview", canPrompt: false }), [false, false, 0, 0, "-"]);
  writePermissionSettings({ reviewTools: ["write_file"] }, env);
  assert.deepEqual(await turn({ mode: "default" }), [false, false, 0, 1, "-"]);
  assert.deepEqual(await turn({ mode: "default", allow: true }), [true, false, 0, 1, "-"]);
  assert.deepEqual(await turn({ mode: "autoReview" }), [true, true, 1, 0, "-"]);
  assert.deepEqual(await turn({ mode: "bypassPermissions" }), [true, false, 0, 0, "-"]);
  answer = '{"decision":"uncertain","reason":"Needs approval."}';
  assert.deepEqual(await turn({ mode: "default" }), [false, false, 0, 1, "-"]);
  assert.deepEqual(await turn({ mode: "autoReview" }), [false, false, 1, 1, "uncertain"]);
  assert.deepEqual(readPermissionSettings(env).reviewTools, ["write_file"]);
  answer = '{"decision":"allow","reason":""}';
  writePermissionSettings({ reviewTools: [] }, env);
  assert.deepEqual(await turn({ mode: "default" }), [false, false, 0, 1, "-"]);
  const once = { mode: "default" as const, allow: true, file: "project-note.txt" };
  assert.deepEqual(await turn({ ...once, saveRules: true }), [true, false, 0, 1, "-"]);
  assert.deepEqual(readPermissionSettings(env).projectRules?.[home]?.allowedTools, ["write_file:" + join(home, once.file)]);
  await rm(join(home, once.file));
  assert.deepEqual(await turn(once), [true, false, 0, 0, "-"]);
  await rm(join(home, once.file));
  assert.deepEqual(await turn({ mode: "default" }), [false, false, 0, 1, "-"]);
  writePermissionSettings({ projectRules: {} }, env);
  assert.deepEqual(await turn({ ...once, allow: false }), [false, false, 0, 1, "-"]);
  writePermissionSettings({ askTools: ["write_file"] }, env);
  assert.deepEqual(await turn(), [false, false, 0, 1, "-"]);
  writePermissionSettings({ askTools: [], allowedTools: ["write_file"] }, env);
  assert.deepEqual(await turn(), [true, false, 0, 0, "-"]);
  writePermissionSettings({ disallowedTools: ["write_file"] }, env);
  assert.deepEqual(await turn(), [false, false, 0, 0, "-"]);
  assert.deepEqual(await turn({ mode: "bypassPermissions" }), [true, false, 0, 0, "-"]);
  assert.deepEqual(await turn(), [false, false, 0, 0, "-"]);
});
