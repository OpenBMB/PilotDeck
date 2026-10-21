import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { ChainModel, createChainFixture, requestText, textResponse } from "../sdk/E-phase2-chain-fixture.js";

test("installed SDK preserves missing/unsupported attachment diagnostics and same-run snapshot boundary", { timeout: 45000 }, async t => {
  const model = new ChainModel(async function* (request) {
    const text = requestText(request).join("\n");
    assert.match(text, /Attachment diagnostics/);
    assert.match(text, /Attachment not found:.*missing\.txt/);
    assert.match(text, /Image attachment not found:.*missing\.png/);
    assert.match(text, /not directly inspectable with read_file/);
    yield* textResponse("The missing files were not inspected; the document needs conversion.");
  });
  const f = await createChainFixture("media-boundary", model);
  t.after(() => f.dispose());
  const docx = join(f.root, "opaque.docx");
  await writeFile(docx, "PK opaque document bytes");
  const consumer = "/tmp/pilotdeck-remediation-E-yfX8pO/consumer";
  const loader = join(consumer, "E-media-boundary.mjs");
  await writeFile(loader, 'export * from "@pilotdeck/sdk";\n');
  const { createPilotDeckClient } = await import(pathToFileURL(loader).href);
  const sourceClient = f.client();
  const session = await sourceClient.sessions.create();
  const client = createPilotDeckClient({ gatewayUrl: f.gatewayUrl, authToken: "local-fixture", projectKey: f.root, cwd: f.root });
  t.after(() => client.close());
  const run = client.runs.start({ sessionId: session.id, runId: "E-media-boundary-run",
    input: { type: "text", text: "Report attachment availability without reading tools." },
    attachments: [
      { type: "file", path: join(f.root, "missing.txt"), name: "missing.txt", metadata: { channelKey: "api_server" } },
      { type: "image", path: join(f.root, "missing.png"), mimeType: "image/png", metadata: { channelKey: "api_server" } },
      { type: "file", path: docx, name: "opaque.docx", metadata: { channelKey: "api_server" } },
    ], options: { tools: ["read_file"], maxTurns: 2 } });
  const events = [];
  for await (const event of run.events()) events.push(event);
  const result = await run.result();
  assert.equal(result.status, "completed");
  assert.equal(model.requests.length, 1);
  assert.equal(f.effects.reads, 0);
  const reference = { projectKey: f.root, sessionId: session.id, runId: run.id };
  const snapshot = await client.runs.get(reference);
  assert.ok(snapshot && snapshot.lastSeq > 0);
  const tail = await client.runs.observe({ ...reference, afterSeq: snapshot.lastSeq });
  assert.deepEqual(tail.events, []);
  const replay = await client.runs.observe({ ...reference, afterSeq: 0, limit: 500 });
  assert.deepEqual(replay.events.map((item: { seq: number }) => item.seq), Array.from({ length: snapshot.lastSeq }, (_, index) => index + 1));
  assert.equal(replay.events.filter((item: { event: { type: string } }) => item.event.type === "turn_completed").length, 1);
  const durable = await client.runs.result(reference);
  assert.equal(durable.output, result.output);
  assert.equal(model.requests.length, 1);
  await writeFile(join(process.env.E_ACCEPTANCE_EVIDENCE!, "media-boundary.json"), JSON.stringify({ result, snapshot, tail, replay,
    requests: model.requests, effects: f.effects, boundary: "Unavailable local attachments explicit in committed input/model request; run.lastSeq boundary plus subsequent events, not a watch API" }, null, 2));
});
