import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/ModelRuntime.js";
import type { PilotConfigSnapshot } from "../../src/pilot/config/types.js";

for (const policy of ["default", "native", "header"]) test(`gateway keeps the ${policy} route across tools, turns and resume while isolating titles and sessions`, async t => {
  const native = policy !== "header";
  const affinity = policy === "default" ? "" : `cacheAffinity: { enabled: true${native ? ", methods: { small: prompt_cache_key, large: prompt_cache_key }" : ""} }`;
  const home = await mkdtemp(join(tmpdir(), "pd-affinity-"));
  await mkdir(join(home, "skills"));
  await writeFile(join(home, "example.txt"), "A synthetic fixture");
  await writeFile(join(home, "pilotdeck.yaml"), `
schemaVersion: 1
agent:
  model: local/small
extension:
  builtinPluginsEnabled: { windows-skills: false, browser-use: false, funasr: false }
memory: { enabled: false }
model:
  providers:
    local:
      protocol: openai
      url: https://example.test/v1
      apiKey: test-key
      ${affinity}
      models: { small: {}, large: {} }
router:
  enabled: true
  scenarios: { default: local/small }
`);
  const requests: { key: string | null; model: string; messages: {role: string}[]; tools: unknown[] }[] = [];
  const titles: (string | null)[] = [];
  const options = {
    pilotHome: home, projectRoot: home, builtinSkillsRoot: join(home, "skills"),
    env: { ...process.env, PILOT_HOME: home, PILOT_AGENT_MODEL: undefined, PILOTDECK_CONFIG_PATH: undefined },
    __testModelFactory: (snapshot: PilotConfigSnapshot) => createModelRuntime(snapshot.config.model, {
      fetch: async (_url, init) => {
        const route = new Headers(init?.headers).get("x-pilotdeck-cache-key");
        const { model, messages, tools, stream, prompt_cache_key } = JSON.parse(String(init?.body));
        assert.ok(native ? !route : !prompt_cache_key);
        const key = native ? prompt_cache_key ?? null : route;
        if (!stream) {
          titles.push(key);
          return Response.json({ choices: [{ message: { role: "assistant", content: JSON.stringify({ title: "Synthetic title" }) },
            finish_reason: "stop" }] });
        }
        requests.push({ key, model, messages, tools });
        const tool = requests.length === 1;
        const delta = tool ? { tool_calls: [{ index: 0, id: "read-1", type: "function",
          function: { name: "read_file", arguments: JSON.stringify({ file_path: join(home, "example.txt") }) } }] }
          : { content: "Synthetic response" };
        const frame = { choices: [{ delta, finish_reason: tool ? "tool_calls" : "stop" }],
          usage: { prompt_tokens: 100, completion_tokens: 4, prompt_cache_hit_tokens: 64 } };
        return new Response(`data: ${JSON.stringify(frame)}\n\ndata: [DONE]\n\n`, { headers: { "content-type": "text/event-stream" } });
      },
    }),
  };
  let local = createLocalGateway(options);
  t.after(async () => { local.dispose(); await rm(home, { recursive: true, force: true }); });
  const turn = async (sessionKey: string, model = "small") => {
    const events = [];
    for await (const event of local.gateway.submitTurn({
      projectKey: home, channelKey: "web", sessionKey, message: "Check the example file",
      modelSelection: { mode: "model", provider: "local", model },
    })) events.push(event);
    assert.deepEqual(events.filter(e => e.type === "error"), []);
    assert.ok(events.some(e => e.type === "turn_completed" && e.finishReason === "completed"));
    return requests.at(-1)!.key;
  };
  const key = await turn("web:one");
  assert.ok(key);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].key, key);
  assert.ok(requests[1].messages.some(m => m.role === "tool"));
  assert.deepEqual(requests[1].tools, requests[0].tools);
  assert.deepEqual(requests[1].messages.slice(0, requests[0].messages.length), requests[0].messages);
  assert.equal(await turn("web:one"), key);
  const secondModel = await turn("web:one", "large");
  assert.ok(secondModel && secondModel !== key);
  assert.equal(await turn("web:one"), key);
  local.dispose();
  local = createLocalGateway(options);
  assert.equal(await turn("web:one"), key);
  const secondSession = await turn("web:two");
  assert.ok(secondSession && secondSession !== key);
  assert.ok(titles.length > 0 && titles.every(header => header === null));
});
