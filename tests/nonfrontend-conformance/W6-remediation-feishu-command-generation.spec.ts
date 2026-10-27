import assert from "node:assert/strict";
import test from "node:test";
import { FeishuChannel } from "../../src/adapters/channel/feishu/FeishuChannel.js";
import { FeishuSessionMapper } from "../../src/adapters/channel/feishu/FeishuSessionMapper.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const input = (text: string) => [{ chatId: "chat", text, eventId: text }];
for (const command of ["/new", "/new old message"]) for (const restart of [false, true]) {
  test(`Feishu retired new command cannot acknowledge or submit after abort wait: ${command}/${restart}`, async () => {
    const gate = deferred<void>(); const entered = deferred<void>(); const sent: string[] = []; let oldTurns = 0; let nextTurns = 0;
    const channel = new FeishuChannel({ connectionMode: "webhook", send: async message => { sent.push(message.text); }, liveReplyOptions: { turnTimeoutMs: 0 } });
    const old = await channel.start({ gateway: { async abortTurn() { entered.resolve(); await gate.promise; }, async *submitTurn() { oldTurns++; } } as any });
    const pending = (channel as any).processInboundMessages(input(command)); await entered.promise;
    const stopping = old.stop(); gate.resolve(); await pending; await stopping;
    const next = restart ? await channel.start({ gateway: { async *submitTurn() { nextTurns++; } } as any }) : undefined;
    try { gate.resolve(); await pending; assert.deepEqual(sent, []); assert.equal(oldTurns, 0); assert.equal(nextTurns, 0); }
    finally { gate.resolve(); await pending; await next?.stop(); await old.stop(); }
  });
}

for (const command of ["/projects", "/switch-project old"]) test(`Feishu retired project command cannot reply or mutate replacement mapping: ${command}`, async () => {
  const gate = deferred<any>(); const entered = deferred<void>(); const sent: string[] = []; let sequence = 0; let publications = 0;
  const mapper = new FeishuSessionMapper(undefined, () => `session-${++sequence}`);
  const channel = new FeishuChannel({ mapper, connectionMode: "webhook", send: async message => { sent.push(message.text); }, onStateChange() { publications++; } });
  const old = await channel.start({ gateway: { async listProjects() { entered.resolve(); return gate.promise; } } as any });
  const pending = (channel as any).processInboundMessages(input(command)); await entered.promise; const stopping = old.stop();
  gate.resolve({ projects: [{ projectKey: "old-project", name: "old", fullPath: "/controlled/old" }] }); await pending; await stopping;
  const next = await channel.start({ gateway: {} as any });
  mapper.bindProject("chat", "replacement-project"); mapper.resolve({ chatId: "chat", text: "/new" });
  const expected = mapper.snapshot(); const expectedPublications = publications;
  try {
    gate.resolve({ projects: [{ projectKey: "old-project", name: "old", fullPath: "/controlled/old" }] }); await pending;
    assert.deepEqual(sent, []); assert.deepEqual(mapper.snapshot(), expected); assert.equal(publications, expectedPublications);
  } finally { gate.resolve({ projects: [] }); await pending; await next.stop(); }
});

test("Feishu current new and project commands retain original acknowledgements and mapper updates", async () => {
  const sent: string[] = []; const submitted: string[] = []; const aborted: any[] = []; let sequence = 0;
  const mapper = new FeishuSessionMapper(undefined, () => `session-${++sequence}`);
  const channel = new FeishuChannel({ mapper, connectionMode: "webhook", send: async message => { sent.push(message.text); }, liveReplyOptions: { turnTimeoutMs: 0 } });
  const handle = await channel.start({ gateway: {
    async abortTurn(value: any) { aborted.push(value); }, async *submitTurn(value: any) { submitted.push(value.message); },
    async listProjects() { return { projects: [{ projectKey: "current-project", name: "current", fullPath: "/controlled/current" }] }; },
  } as any });
  try {
    await (channel as any).processInboundMessages(input("/new"));
    await (channel as any).processInboundMessages(input("/new current message"));
    await (channel as any).processInboundMessages(input("/projects"));
    await (channel as any).processInboundMessages(input("/switch-project current"));
    assert.equal(aborted.length, 2); assert.deepEqual(submitted, ["current message"]);
    assert.equal(sent.length, 3); assert.match(sent[0], /新会话/); assert.match(sent[1], /current/); assert.match(sent[2], /current/);
    assert.equal(mapper.getProject("chat"), "current-project"); assert.equal(mapper.getSession("chat"), "feishu:chat=chat:s_session-3");
  } finally { await handle.stop(); }
});
