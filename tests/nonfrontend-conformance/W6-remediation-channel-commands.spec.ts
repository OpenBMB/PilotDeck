import assert from "node:assert/strict";
import test from "node:test";
import { executeChannelCommand, resolveCommand, getRegisteredCommands } from "../../src/adapters/channel/protocol/ChannelCommandRegistry.js";

function fixture(projects: unknown[] = []) {
  const replies: string[] = []; const calls: string[] = [];
  const context = { gateway: { async listProjects() { calls.push("list"); return { projects }; } } as any,
    chatId: "fixture-chat", channelKey: "fixture", getProject: () => "selected", logger: { error() {} },
    bindProject(key: string) { calls.push(`bind:${key}`); }, resetSession() { calls.push("reset"); },
    async reply(text: string) { calls.push("reply"); replies.push(text); } };
  return { context, replies, calls };
}

test("channel original registry resolves names and aliases while forwarding non-system commands", async () => {
  const f = fixture();
  for (const command of getRegisteredCommands()) {
    assert.equal(resolveCommand(`/${command.name}`)?.command, command);
    for (const alias of command.aliases ?? []) assert.equal(resolveCommand(`/${alias}`)?.command, command);
  }
  for (const text of ["ordinary", "/unknown", "/plan", "/new"]) assert.equal(await executeChannelCommand(text, f.context), false);
  assert.deepEqual(f.calls, []);
});

test("channel project switch resolves original match then binds and resets before one acknowledgement", async () => {
  const f = fixture([{ projectKey: "selected", name: "Alpha", fullPath: "/fixture/alpha" },
    { projectKey: "beta", name: "Beta", fullPath: "/fixture/beta" }]);
  assert.equal(await executeChannelCommand("/switch-project BETA", f.context), true);
  assert.deepEqual(f.calls, ["list", "bind:beta", "reset", "reply"]);
  assert.match(f.replies[0], /Beta/); assert.match(f.replies[0], /\/fixture\/beta/);
  f.calls.length = 0; await executeChannelCommand("/switch-project absent", f.context);
  assert.deepEqual(f.calls, ["list", "reply"]);
});

test("channel project lookup failure reports once without binding or normal Gateway submission", async () => {
  const f = fixture(); let lookups = 0;
  f.context.gateway.listProjects = async () => { lookups++; throw new Error("original lookup failure"); };
  assert.equal(await executeChannelCommand("/switch-project selected", f.context), true);
  assert.equal(lookups, 1); assert.deepEqual(f.calls, ["reply"]); assert.match(f.replies[0], /original lookup failure/);
});

test("channel help and empty projects remain local and invalid update arguments execute no updater", async () => {
  const f = fixture();
  await executeChannelCommand("/projects", f.context); assert.equal(f.replies.length, 1);
  await executeChannelCommand("/help", f.context);
  for (const command of getRegisteredCommands()) assert.ok(f.replies[1].includes(`/${command.name}`));
  f.calls.length = 0; await executeChannelCommand("/update unsupported", f.context);
  assert.deepEqual(f.calls, ["reply"]); assert.match(f.replies.at(-1)!, /update check/);
});

test("channel search provider rejection retains original failure text without retry", async () => {
  const f = fixture(); let searched = 0;
  const context = { ...f.context, pilotHome: "/fixture", sessionSearch: { async search() { searched++; throw new Error("original search failure"); } } };
  assert.equal(await executeChannelCommand("/search selected", context), true);
  assert.equal(searched, 1); assert.equal(f.replies.length, 1); assert.match(f.replies[0], /original search failure/);
});
