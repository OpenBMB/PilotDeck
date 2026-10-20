import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import test from "node:test";
import ts from "typescript";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { FileHistoryStore } from "../../src/session/filesystem/FileHistoryStore.js";
import { readSubagentWebMessages, readWebSessionMessages } from "../../src/web/server/readSessionMessages.js";
import type { GatewayStoredUserDialog } from "../../src/gateway/user-dialog/GatewayUserDialogStore.js";

for (const legacy of [false, true]) {
  test(`six E transcript callers preserve ${legacy ? "supplied legacy recovery" : "native no-recovery"} and explicit command writes`, async t => {
    const root = await mkdtemp(join(tmpdir(), "pilotdeck-E-query-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    await writeFile(join(root, "pilotdeck.yaml"), `
schemaVersion: 1
agent:
  model: test/test
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: test-only
      models:
        test:
          capabilities:
            supportsToolUse: true
`);
    const sessionId = "query-session";
    const input = { sessionKey: sessionId, projectKey: root };
    const seed = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const child = seed.createSidechainStorage({ sessionId: "child-session", subagentId: "child" });
    await seed.transcript.recordAcceptedInput(sessionId, "turn", [{ role: "user", content: [{ type: "text", text: "hello" }] }]);
    await seed.transcript.recordSubagentStarted(sessionId, "turn", {
      subagentId: "child", subagentType: "explore", prompt: "inspect",
      transcriptRelativePath: relative(dirname(seed.transcriptPath), child.transcriptPath),
      subagentSessionId: "child-session",
    });
    await child.transcript.recordDurableMessage("child-session", "child-turn", {
      role: "assistant", content: [{ type: "text", text: "child result" }],
    });
    await child.dispose();
    const file = join(root, "note.txt");
    await writeFile(file, "before\n");
    const history = new FileHistoryStore({
      backupDir: seed.fileHistoryDir,
      onSnapshotRecorded: async snapshot => seed.transcript.recordFileSnapshot(sessionId, "turn", {
        messageId: snapshot.messageId, trackedFileBackups: snapshot.trackedFileBackups,
        expectedFileStates: snapshot.expectedFileStates, snapshotTimestamp: snapshot.timestamp,
      }),
    });
    await history.trackEdit(file, "turn");
    await writeFile(file, "after\n");
    await history.markEditCommitted(file, "turn");
    await seed.dispose();
    const calls: string[] = [];
    const storageFactory = (options: Parameters<typeof createAgentProjectSessionStorage>[0]) => {
      const storage = createAgentProjectSessionStorage(options);
      const read = storage.readTranscript!.bind(storage);
      storage.readTranscript = async options => {
        calls.push("read");
        assert.equal("replacementRecovery" in (options ?? {}), false);
        return read(options);
      };
      if (legacy) storage.recoverTranscriptReplacements = async () => { calls.push("recover"); };
      else assert.equal(storage.recoverTranscriptReplacements, undefined);
      return storage;
    };
    const webStorage = storageFactory({ projectRoot: root, pilotHome: root, sessionId });
    const pending: GatewayStoredUserDialog[] = [{
      createdAt: new Date(0).toISOString(),
      request: { type: "user_dialog_request", requestId: "dialog", dialogKind: "input", toolCallId: "tool", toolName: "request_user_input", prompt: "answer" },
    }];
    const local = createLocalGateway({
      projectRoot: root, pilotHome: root,
      nativeSessionStorage: { getProjectChatDir: options => getPilotProjectChatDir(options.projectRoot, options.pilotHome), createSessionStorage: storageFactory },
      userDialogStore: { put() {}, list: () => pending, remove() { pending.splice(0); } },
    });
    t.after(async () => { await local.dispose(); await webStorage.dispose(); });
    const original = await readFile(seed.transcriptPath, "utf8");
    const checkRead = async (operation: () => Promise<unknown>) => {
      calls.length = 0;
      const result = await operation();
      assert.deepEqual(calls, legacy ? ["recover", "read"] : ["read"]);
      return result;
    };
    const webOptions = { projectRoot: root, pilotHome: root, storage: webStorage, sessionCatalog: { async list() { return []; } } };
    const web = await checkRead(() => readWebSessionMessages(input, webOptions));
    assert.ok(web);
    const side = await checkRead(() => readSubagentWebMessages({ ...input, subagentId: "child" }, webOptions));
    assert.equal((side as { messages: { text: string }[] }).messages[0]?.text, "child result");
    const archive = await checkRead(() => local.gateway.exportSessionTranscript!(input));
    assert.equal((archive as { messages: { text: string }[] }).messages[0]?.text, "hello");
    await checkRead(() => local.gateway.nativeArchiveManifest!(input));
    await checkRead(() => local.gateway.nativeArchiveEntries!(input));
    await checkRead(() => local.gateway.rewindFiles!({ ...input, userMessageId: "turn", dryRun: true }));
    assert.equal(await readFile(file, "utf8"), "after\n");
    assert.equal(await readFile(seed.transcriptPath, "utf8"), original);
    const rewind = await checkRead(() => local.gateway.rewindFiles!({ ...input, userMessageId: "turn" }));
    assert.equal((rewind as { canRewind: boolean }).canRewind, true);
    assert.equal(await readFile(file, "utf8"), "before\n");
    const recovered = await checkRead(() => local.gateway.respondUserDialog({ ...input, requestId: "dialog", result: { behavior: "answered", value: "approved" } }));
    assert.deepEqual(recovered, { delivered: true, recovered: true, reason: "gateway_restarted" });
    assert.equal(pending.length, 0);
    const persisted = await readFile(seed.transcriptPath, "utf8");
    assert.notEqual(persisted, original);
    assert.match(persisted, /approved/);
    assert.match(persisted, /"type":"turn_result"/);
  });
}

test("all six caller expressions explicitly select recovery from a callable original capability", async () => {
  for (const [path, count] of [
    ["src/web/server/readSessionMessages.ts", 2],
    ["src/cli/createLocalGateway.ts", 2],
    ["src/cli/ProjectRuntimeRegistry.ts", 2],
  ] as const) {
    const source = await readFile(join(process.cwd(), path), "utf8");
    const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
    let found = 0;
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "readAgentProjectSessionTranscript") {
        found++;
        const options = node.arguments[1];
        assert.ok(options && ts.isObjectLiteralExpression(options));
        const property = options.properties.find(value => ts.isPropertyAssignment(value) && value.name.getText(ast) === "replacementRecovery");
        assert.ok(property && ts.isPropertyAssignment(property) && ts.isConditionalExpression(property.initializer));
        const choice = property.initializer;
        assert.equal(choice.condition.getText(ast), `typeof ${node.arguments[0]!.getText(ast)}.recoverTranscriptReplacements === "function"`);
        assert.equal(choice.whenTrue.getText(ast), '"legacy"');
        assert.equal(choice.whenFalse.getText(ast), '"none"');
      }
      ts.forEachChild(node, visit);
    };
    visit(ast);
    assert.equal(found, count, path);
  }
});
