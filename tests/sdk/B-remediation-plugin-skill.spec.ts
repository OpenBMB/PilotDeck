import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { ChainModel, createChainFixture, textResponse, toolResponse } from "./E-phase2-chain-fixture.js";

test("session plugin skill prompt and read_skill consume the same contribution body", { timeout: 30000 }, async () => {
  const model = new ChainModel(async function* (request, index) {
    if (index === 1) {
      assert.match(JSON.stringify(request), /B-plugin:demo/);
      yield* toolResponse("read_skill", { skillName: "B-plugin:demo" });
      return;
    }
    assert.match(JSON.stringify(request), /B_PLUGIN_GENERATION_BODY/);
    assert.doesNotMatch(JSON.stringify(request), /Skill .*not found/);
    yield* textResponse("Plugin skill read");
  });
  const fixture = await createChainFixture("B-plugin-skill", model, false);
  const plugin = join(fixture.root, "B-plugin");
  try {
    await mkdir(join(plugin, "skills", "demo"), { recursive: true });
    await writeFile(join(plugin, "plugin.json"), JSON.stringify({ name: "B-plugin", version: "1.0.0", skills: ["./skills/demo"] }));
    await writeFile(join(plugin, "skills", "demo", "SKILL.md"), "---\nname: B-demo\ndescription: B session skill\n---\nB_PLUGIN_GENERATION_BODY\n");
    const events = [];
    for await (const event of fixture.local.gateway.submitTurn({ sessionKey: "B:plugin-skill", projectKey: fixture.root,
      workspaceCwd: fixture.root, channelKey: "test", message: "Read the plugin skill", mode: "bypassPermissions",
      sdkSessionConfig: { plugins: [{ type: "local", path: plugin }] } })) events.push(event);
    assert.equal(model.requests.length, 2);
    const terminal = events.find(event => event.type === "turn_completed");
    assert.ok(terminal?.type === "turn_completed");
    assert.equal(terminal.resultType, "success");
    assert.equal(terminal.finishReason, "completed");
  } finally { await fixture.dispose(); }
});
