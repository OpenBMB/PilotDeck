import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import test from "node:test";
import { stringify } from "yaml";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import { readTranscript } from "../../src/session/transcript/TranscriptReader.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";

test("W6 HTTP native format restores supported envelopes and refuses unknown versions before remote calls", { timeout: 25000 }, async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "w6-http-format-")));
  const calls: string[] = [];
  const requests: unknown[] = [];
  const server = createServer(async (req, res) => {
    try {
      assert.equal(req.url, "/model");
      res.setHeader("content-type", "application/json");
      if (req.method === "GET") {
        calls.push("manifest");
        res.end(JSON.stringify({ protocolVersion: "2.0", implementationId: "model",
          contract: "pilotdeck.model/v1", transport: "module-http-v2", methods: ["prepare", "stream"] }));
        return;
      }
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const operation = body.payload.operation as string;
      assert.ok(operation === "prepare" || operation === "stream");
      calls.push(operation);
      if (operation === "stream") requests.push(body.payload.request);
      const payload = operation === "prepare"
        ? { prepared: { request: body.payload.request, provider: "remote", model: "m" } }
        : { events: [{ type: "request_started", provider: "remote", model: "m" },
          { type: "message_start", role: "assistant" }, { type: "text_delta", text: "HTTP_FORMAT_ORIGINAL_ANSWER" },
          { type: "message_end", finishReason: "stop" }] };
      res.end(JSON.stringify({ kind: "response", messageId: `response-${body.messageId}`,
        inReplyTo: body.messageId, requestId: body.requestId, ok: true, payload }));
    } catch (error) { res.destroy(error as Error); }
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  await writeFile(join(root, "pilotdeck.yaml"), stringify({ schemaVersion: 1, agent: { model: "remote/m" },
    router: { enabled: false }, telemetry: { enabled: false }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { remote: { protocol: "openai", url: "http://127.0.0.1:1", apiKey: "fixture", models: { m: {} } } } },
    modules: { modelProvider: { enabled: true, implementationId: "model", contract: "pilotdeck.model/v1",
      transport: "module-http-v2", endpoint: `http://127.0.0.1:${address.port}`, manifestPath: "/model", callPath: "/model",
      methods: ["prepare", "stream"] }, skills: { enabled: false }, knowledge: { enabled: false } },
  }));
  const create = () => createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root },
    sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }) });
  let local: ReturnType<typeof create> | undefined;
  try {
    local = create();
    const events: GatewayEvent[] = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: "original", projectKey: root,
      runId: "http-format-run", channelKey: "test", message: "HTTP_FORMAT_ORIGINAL_INPUT" })) events.push(event);
    assert.equal(events.filter(event => event.type === "turn_completed" && event.resultType === "success").length, 1);
    assert.ok(JSON.stringify(events).includes("HTTP_FORMAT_ORIGINAL_ANSWER"));
    await local.dispose(); local = undefined;
    assert.deepEqual(calls, ["manifest", "prepare", "stream"]);
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "original" });
    const path = storage.transcriptPath;
    await storage.dispose();
    const original = (await readFile(path, "utf8")).trim().split("\n").map(line => JSON.parse(line) as Record<string, unknown>);
    assert.ok(original.length > 1);
    const logical = original.map(row => {
      const value = { ...row }; delete value.transcriptFormatVersion; return value;
    });
    const companions = async () => (await readdir(dirname(path))).filter(name => name.startsWith(basename(path) + ".")).sort();
    const originalCompanions = await companions();
    assert.equal(originalCompanions.includes(basename(path) + ".writer.lock"), false);
    for (const version of [undefined, 0, 1, 2, -1, "1"]) {
      const supported = version === undefined || version === 0 || version === 1;
      const rows = logical.map((row, index) => ({ ...row,
        ...(version === undefined ? {} : { transcriptFormatVersion: supported || index === 1 ? version : 1 }),
      }));
      const bytes = rows.map(row => JSON.stringify(row)).join("\n") + "\n";
      await writeFile(path, bytes);
      local = create();
      const boundary = calls.length;
      const resumed: GatewayEvent[] = [];
      let refusal: unknown;
      try {
        for await (const event of local.gateway.submitTurn({ sessionKey: "original", projectKey: root,
          runId: `format-resume-${typeof version}-${String(version)}`, channelKey: "test", message: "HTTP_FORMAT_NEXT_INPUT" })) resumed.push(event);
      } catch (error) { refusal = error; }
      if (supported) {
        assert.equal(refusal, undefined);
        assert.equal(resumed.filter(event => event.type === "turn_completed" && event.resultType === "success").length, 1);
        assert.deepEqual(calls.slice(boundary), ["manifest", "prepare", "stream"]);
        for (const text of ["HTTP_FORMAT_ORIGINAL_INPUT", "HTTP_FORMAT_ORIGINAL_ANSWER", "HTTP_FORMAT_NEXT_INPUT"]) {
          assert.ok(JSON.stringify(requests.at(-1)).includes(text));
        }
        assert.ok(local.gateway.readSessionMessages);
        const history = await local.gateway.readSessionMessages({ sessionKey: "original", projectKey: root });
        assert.ok(JSON.stringify(history.messages).includes("HTTP_FORMAT_ORIGINAL_INPUT"));
        assert.ok(JSON.stringify(history.messages).includes("HTTP_FORMAT_ORIGINAL_ANSWER"));
        const saved = (await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: "original" })).entries;
        assert.deepEqual(saved.slice(0, logical.length), logical);
        for (const type of ["accepted_input", "turn_result"]) {
          assert.deepEqual(saved.filter(row => row.type === type).slice(0, 1), logical.filter(row => row.type === type));
          assert.equal(saved.filter(row => row.type === type).length, 2);
        }
      } else {
        assert.ok(refusal || resumed.some(event => event.type === "error"));
        assert.equal(resumed.some(event => event.type === "input_accepted"), false);
        assert.equal(resumed.some(event => event.type === "turn_completed" && event.resultType === "success"), false);
        assert.equal(calls.length, boundary);
        await assert.rejects(readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: "original" }), /recovery refused/);
        const history = await readTranscript(path);
        assert.deepEqual(history.entries, []);
        assert.ok(history.diagnostics.some(item => item.code === "transcript_format_unsupported" && item.severity === "error"));
      }
      await local.dispose(); local = undefined;
      const after = await readFile(path, "utf8");
      if (supported) assert.equal(after.startsWith(bytes), true);
      else assert.equal(after, bytes);
      assert.deepEqual(await companions(), originalCompanions);
    }
  } finally {
    try { await local?.dispose(); } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      await rm(root, { recursive: true, force: true });
    }
  }
});
