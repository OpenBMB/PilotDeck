import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { GatewayUserDialogJournal } from "../../src/gateway/user-dialog/GatewayUserDialogJournal.js";

const request = { type: "user_dialog_request", requestId: "original", dialogKind: "input", toolCallId: "tool", toolName: "request_user_input", prompt: "Original prompt" } as const;
const wait = { id: "wait-original", owner: "gateway-user-dialog-channel", scope: { sessionId: "session", projectKey: "/project" }, operationId: "tool",
  generation: "generation", reason: "user-input", inputKind: "input", recovery: "next-turn-context", confirmation: "process-local" };
const malformed = [
  { ...request, requestId: "" }, { ...request, requestId: " " }, { ...request, toolCallId: undefined }, { ...request, toolName: 1 }, { ...request, prompt: undefined },
  { ...request, dialogKind: "unknown" }, { ...request, placeholder: 2 }, { ...request, allowEmpty: "false" },
  { ...request, dialogKind: "select" }, { ...request, dialogKind: "select", choices: [null] }, { ...request, dialogKind: "select", choices: [{ value: 1 }] },
  { ...request, dialogKind: "select", choices: [{ value: "a", label: 1 }] }, { ...request, dialogKind: "select", choices: [], defaultValue: true },
  { ...request, dialogKind: "confirm", defaultValue: "yes" }, { ...request, dialogKind: "confirm", confirmLabel: false },
  { ...request, dialogKind: "form" }, { ...request, dialogKind: "form", schema: { type: "string" } },
  { ...request, dialogKind: "form", schema: { type: "object", properties: { field: { type: "invalid" } } } },
  ...[null, {}, { ...wait, id: "" }, { ...wait, owner: "unknown" }, { ...wait, scope: null }, { ...wait, scope: { sessionId: 1 } },
    { ...wait, scope: { sessionId: "session", projectKey: 1 } }, { ...wait, operationId: 1 }, { ...wait, generation: "" },
    { ...wait, reason: "unknown" }, { ...wait, inputKind: "form" }, { ...wait, recovery: "unknown" }, { ...wait, confirmation: "unknown" }].map(wait => ({ ...request, wait })),
];

for (const [index, invalid] of malformed.entries()) test(`Dialog journal rejects malformed persisted request ${index} without rewriting original bytes`, async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "journal-invalid-")); const path = join(root, "original.dialogs.json");
  const raw = JSON.stringify({ version: 1, dialogs: [invalid] }); await writeFile(path, raw);
  try {
    const journal = new GatewayUserDialogJournal(path); assert.throws(() => journal.recover(), /invalid dialog journal record/);
    assert.equal(await readFile(path, "utf8"), raw); assert.throws(() => journal.record(request), /invalid dialog journal record/); assert.equal(await readFile(path, "utf8"), raw);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("Dialog journal rejects malformed new request before replacing prior valid journal", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "journal-admission-")); const path = join(root, "original.dialogs.json");
  try {
    const journal = new GatewayUserDialogJournal(path); journal.record(request); const raw = await readFile(path, "utf8");
    for (const invalid of malformed) { assert.throws(() => journal.record(invalid as any), /invalid dialog journal request/); assert.equal(await readFile(path, "utf8"), raw); }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("Dialog journal retains all original request variants, immutable copies and restart-terminal recovery", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "journal-valid-")); const path = join(root, "original.dialogs.json");
  const valid = [{ ...request, wait }, { ...request, requestId: "select", dialogKind: "select", choices: [{ value: "", label: "empty", description: "original" }], defaultValue: "" },
    { ...request, requestId: "confirm", dialogKind: "confirm", defaultValue: false, confirmLabel: "OK", cancelLabel: "Cancel" },
    { ...request, requestId: "form", dialogKind: "form", schema: { type: "object", properties: { field: { type: "string" } } } }];
  try {
    const journal = new GatewayUserDialogJournal(path, { now: () => new Date("2026-10-23T00:00:00.000Z") });
    for (const value of valid) journal.record(value as any);
    const first = journal.recover(); assert.deepEqual(first.map(item => item.request), valid);
    assert.ok(first.every(item => item.reason === "gateway_restarted" && item.recovery === "next_turn_context"));
    first[0]!.request.prompt = "mutated"; assert.equal(journal.recover()[0]?.request.prompt, request.prompt);
    journal.record({ ...request, prompt: "updated" }); assert.equal(journal.recover().length, 4); assert.equal(journal.recover()[0]?.request.prompt, "updated");
    journal.remove("select"); assert.equal(journal.recover().length, 3); journal.clear(); assert.deepEqual(journal.recover(), []);
  } finally { await rm(root, { recursive: true, force: true }); }
});
