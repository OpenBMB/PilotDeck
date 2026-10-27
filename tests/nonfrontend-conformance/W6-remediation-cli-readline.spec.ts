import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import test from "node:test";
import { CliChannel } from "../../src/adapters/channel/cli/CliChannel.js";

for (const fails of [false, true]) test(`CLI interactive readline releases input listeners when turn fails=${fails}`, async () => {
  const input = new PassThrough({ autoDestroy: false }); const output = new PassThrough(); const original = new Error("original turn failure");
  const baseline = input.listenerCount("data"); let submitted = 0;
  const channel = new CliChannel({ input, output, error: output, probe: false, sessionKey: "original-session" });
  const starting = channel.start({ gateway: { async *submitTurn(request: any) {
    submitted++; assert.equal(request.canPrompt, false); assert.equal(request.sessionKey, "original-session");
    if (fails) throw original;
    yield { type: "assistant_text_delta", text: "original answer" };
  } } as any });
  starting.catch(() => {}); input.write("original prompt\n");
  try {
    if (fails) await assert.rejects(starting, error => error === original);
    else { input.end(); await (await starting).stop(); }
    assert.equal(submitted, 1);
    assert.equal(input.listenerCount("data"), baseline, "failed interactive channel must retire readline input listener");
    assert.equal(input.destroyed, false, "readline cleanup must not destroy borrowed input");
  } finally { input.end(); input.destroy(); output.destroy(); await starting.catch(() => {}); }
});

test("CLI failed interactive instance releases borrowed input before a new instance starts", async () => {
  const input = new PassThrough({ autoDestroy: false }); const output = new PassThrough(); let turns = 0;
  const gateway = { async *submitTurn() { turns++; throw new Error("original failure"); } };
  try {
    for (const prompt of ["first", "second"]) {
      const channel = new CliChannel({ input, output, error: output, probe: false });
      const pending = channel.start({ gateway: gateway as any }); pending.catch(() => {});
      input.write(`${prompt}\n`); await assert.rejects(pending, /original failure/);
      assert.equal(input.listenerCount("data"), 0); assert.equal(input.destroyed, false);
    }
    assert.equal(turns, 2);
  } finally { input.destroy(); output.destroy(); }
});

test("CLI argv path submits exact joined prompt without acquiring borrowed stdin", async () => {
  const input = new PassThrough({ autoDestroy: false }); const output = new PassThrough(); const requests: any[] = [];
  try {
    const channel = new CliChannel({ input, output, probe: false, argv: ["original", "prompt"] });
    const handle = await channel.start({ gateway: { async *submitTurn(request: any) { requests.push(request); } } as any });
    await handle.stop(); assert.equal(input.listenerCount("data"), 0); assert.equal(input.destroyed, false);
    assert.equal(requests.length, 1); assert.equal(requests[0].message, "original prompt"); assert.equal(requests[0].canPrompt, false);
  } finally { input.destroy(); output.destroy(); }
});
