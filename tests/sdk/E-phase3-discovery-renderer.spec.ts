import assert from "node:assert/strict";
import test from "node:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadPluginFromPath } from "../../src/extension/plugins/loading/PluginLoader.js";
import { renderBrowserUserDialog } from "../../packages/sdk/src/browser-dialog.js";
import { renderTerminalUserDialog } from "../../packages/sdk/src/terminal-dialog.js";
import type { PilotDeckUserDialogRequest } from "../../packages/sdk/src/types.js";
import { ChainModel, createChainFixture, textResponse, toolResponse } from "./E-phase2-chain-fixture.js";

test("explicit empty manifest contribution arrays suppress defaults and relative skill paths resolve from the plugin", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-plugin-paths-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const folder of ["commands", "skills", "output-styles", "nested/custom"]) await mkdir(join(root, folder), { recursive: true });
  await writeFile(join(root, "commands/default.md"), "default command");
  await writeFile(join(root, "skills/SKILL.md"), "default skill");
  await writeFile(join(root, "output-styles/default.md"), "default style");
  await writeFile(join(root, "nested/custom/SKILL.md"), "---\nname: custom\ndescription: Custom skill\n---\nRelative selected body");
  const manifest = join(root, "plugin.json");
  await writeFile(manifest, JSON.stringify({ name: "example", version: "1.0.0", commands: [], skills: [], outputStyles: [] }));
  const empty = await loadPluginFromPath(root, "project");
  assert.deepEqual(empty.commands, []);
  assert.deepEqual(empty.skills, []);
  assert.deepEqual(empty.outputStyles, []);
  await writeFile(manifest, JSON.stringify({ name: "example", version: "1.0.0", commands: [], skills: ["./nested/custom"], outputStyles: [] }));
  const relative = await loadPluginFromPath(root, "project");
  assert.equal(relative.skills?.length, 1);
  assert.equal(relative.skills[0].path, join(root, "nested/custom/SKILL.md"));
  assert.match(relative.skills[0].content, /Relative selected body/);
});

test("native session skills empty filter hides prompts and denies read_skill without loading any body", { timeout: 45000 }, async t => {
  const model = new ChainModel(async function* (_request, index) {
    if (index === 1) yield* toolResponse("read_skill", { skillName: "hidden" });
    else yield* textResponse("finished without a skill");
  });
  const f = await createChainFixture("phase3-empty-skills", model);
  t.after(() => f.dispose());
  const skill = join(f.pilotHome, "skills/hidden");
  await mkdir(skill, { recursive: true });
  await writeFile(join(skill, "SKILL.md"), "---\nname: hidden\ndescription: Hidden description\n---\nSECRET_SKILL_BODY");
  const events = [];
  for await (const event of f.local.gateway.submitTurn({ sessionKey: "sdk:empty-skills", projectKey: f.root,
    workspaceCwd: f.root, channelKey: "test", message: "Try reading the hidden skill", mode: "bypassPermissions",
    sdkSessionConfig: { skills: [] } })) events.push(event);
  assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
  assert.equal(model.requests.length, 2);
  assert.doesNotMatch(model.requests[0].systemPrompt ?? "", /Hidden description|skills\/hidden\/SKILL.md/);
  assert.match(JSON.stringify(events), /Skill 'hidden' not found/);
  assert.doesNotMatch(JSON.stringify(events), /SECRET_SKILL_BODY/);
  const client = f.client();
  const session = await client.sessions.create();
  const run = client.runs.start({ sessionId: session.id, input: { type: "text", text: "No skills" },
    options: { skills: [], tools: ["read_skill"] } });
  for await (const _event of run.events()) { /* public SDK empty filter must reach Gateway */ }
  assert.equal((await run.result()).status, "completed");
});

test("existing renderers explicitly cancel unknown or unsupported kinds without invoking fallback I/O", async () => {
  const unexpected = { requestId: "unknown", dialogKind: "future-widget", payload: {} } as unknown as PilotDeckUserDialogRequest;
  const elicitation: PilotDeckUserDialogRequest = { requestId: "elicitation", dialogKind: "elicitation",
    payload: { sessionId: "session", questions: [] } };
  const driver = { prompt: () => assert.fail("unsupported kind must not prompt"),
    confirm: () => assert.fail("unsupported kind must not confirm") };
  const io = { ask: async () => assert.fail("unsupported kind must not ask"), write() {} };
  for (const request of [unexpected, elicitation]) {
    assert.equal((await renderBrowserUserDialog(request, { driver })).behavior, "cancelled");
    assert.equal((await renderTerminalUserDialog(request, { io })).behavior, "cancelled");
  }
});

test("browser custom renderer can decline to native fallback and missing fallback cancels explicitly", async () => {
  const request: PilotDeckUserDialogRequest = { requestId: "input", dialogKind: "input",
    payload: { sessionId: "session", toolCallId: "tool", toolName: "request_user_input", prompt: "Value?" } };
  let rendered = 0;
  let prompted = 0;
  assert.deepEqual(await renderBrowserUserDialog(request, { driver: {
    render: () => { rendered++; return undefined; }, prompt: () => { prompted++; return "answer"; },
  } }), { behavior: "answered", value: "answer" });
  assert.equal(rendered, 1);
  assert.equal(prompted, 1);
  assert.deepEqual(await renderBrowserUserDialog(request, { driver: { render: () => undefined } }),
    { behavior: "cancelled", reason: "browser dialog renderer failed" });
});
