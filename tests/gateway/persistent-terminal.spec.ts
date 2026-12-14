import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime, type CanonicalModelEvent } from "../../src/model/index.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";
import type { TerminalInput, TerminalOutput } from "../../src/runtime/terminal/PersistentTerminalRuntime.js";

test("Gateway terminals survive turns, isolate sessions, count as active work and close on eviction/reload", { timeout: 30_000 }, async t => {
  const home = await mkdtemp(join(tmpdir(), "pilotdeck-gateway-terminal-"));
  const configPath = join(home, "pilotdeck.yaml");
  const script = join(home, "interactive.cjs");
  await writeFile(script, `
    console.log('READY=' + process.pid);
    let state = 'initial';
    require('node:readline').createInterface({input: process.stdin}).on('line', line => {
      if (line.startsWith('set ')) { state = line.slice(4); console.log('SAVED'); }
      if (line === 'get') console.log('STATE=' + state);
    });
  `);
  await writeFile(configPath, `schemaVersion: 1
agent: { model: test/model }
model:
  providers:
    test:
      protocol: openai
      url: https://example.test/v1
      apiKey: fixture-key
      models: { model: {} }
runtime: { python: { enabled: false } }
extension:
  builtinPluginsEnabled: { windows-skills: false, browser-use: false, funasr: false }
telemetry: { enabled: false }
`);
  let action: TerminalInput = { command: `"${process.execPath}" "${script}"` };
  const local = createLocalGateway({ pilotHome: home, projectRoot: home, builtinSkillsRoot: join(home, "skills"),
    permissionMode: "bypassPermissions", env: { PATH: process.env.PATH, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath },
    __testModelFactory(snapshot) {
      return { ...createModelRuntime(snapshot.config.model),
        async *stream(request): AsyncIterable<CanonicalModelEvent> {
          assert.ok(request.tools?.some(tool => tool.name === "terminal"));
          yield { type: "message_start", role: "assistant" };
          if (!request.messages.at(-1)?.content.some(block => block.type === "tool_result")) {
            const call = { id: "terminal-call", name: "terminal", input: action };
            yield { type: "tool_call_start", id: call.id, name: call.name };
            yield { type: "tool_call_end", toolCall: call };
            yield { type: "message_end", finishReason: "tool_call" };
          } else {
            yield { type: "text_delta", text: "Observed terminal." };
            yield { type: "message_end", finishReason: "stop" };
          }
        },
        async complete() { return { role: "assistant" as const, content: [{ type: "text" as const, text: '{"title":"Terminal test"}' }], finishReason: "stop" as const }; },
      };
    },
  });
  t.after(async () => {
    await local.gateway.closeSession({ sessionKey: "web:terminal" });
    await local.gateway.closeSession({ sessionKey: "web:other" });
    local.dispose();
    // ConPTY closes its output worker asynchronously after the shell exits.
    await rm(home, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  });
  const turn = async (input: TerminalInput, sessionKey = "web:terminal", expectOk = true) => {
    action = input;
    const events: GatewayEvent[] = [];
    for await (const event of local.gateway.submitTurn({ projectKey: home, sessionKey, channelKey: "web", message: "Use the terminal." })) events.push(event);
    assert.deepEqual(events.filter(event => event.type === "error"), []);
    const results = events.filter(event => event.type === "tool_call_finished");
    assert.equal(results.length, 1);
    const result = results[0]!;
    assert.equal(result.ok, expectOk, result.resultPreview);
    return result.data as TerminalOutput | undefined;
  };
  const start = action;
  const first = (await turn(start))!;
  assert.equal(first.status, "running");
  assert.equal((await local.gateway.describeServer()).activeTaskCount, 1);
  const id = first.terminal_id;
  await turn({ terminal_id: id, is_input: true, command: "set retained\n" });
  let read = (await turn({ terminal_id: id, is_input: true, command: "get\n" }))!;
  let output = read.output;
  for (let i = 0; i < 8 && !output.includes("STATE=retained"); i++) {
    read = (await turn({ terminal_id: id, command: "" }))!;
    output += read.output;
  }
  assert.match(output, /STATE=retained/);
  assert.equal(read.terminal_id, id);
  await turn({ terminal_id: id, is_input: true, command: "get\n" }, "web:other", false);
  assert.equal((await local.gateway.describeServer()).activeTaskCount, 1);
  await local.gateway.closeSession({ sessionKey: "web:terminal" });
  assert.equal((await local.gateway.describeServer()).activeTaskCount, 0);
  await turn({ terminal_id: id, command: "" }, "web:terminal", false);

  const next = (await turn(start))!;
  await local.gateway.reloadExtensions!({ projectKey: home });
  assert.equal((await local.gateway.describeServer()).activeTaskCount, 1, "Invalidation keeps the current owner alive until recreation");
  await turn({ terminal_id: next.terminal_id, command: "" }, "web:terminal", false);
  assert.equal((await local.gateway.describeServer()).activeTaskCount, 0);
  await turn(start);
  local.dispose();
  assert.equal((await local.gateway.describeServer()).activeTaskCount, 0, "Gateway shutdown terminates remaining sessions' terminals");
});
