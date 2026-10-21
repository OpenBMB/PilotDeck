import assert from "node:assert/strict";
import test from "node:test";
import { createA2AServerContinuationPolicy, createA2AServerTaskTokenVerifier, A2AServerContinuationError,
  validateA2AServerExecutingInputContinuation, validateA2AServerExecutingPermissionContinuation } from "../../src/permission/A2AServerContinuationPolicy.js";
import type { A2AServerTaskBinding } from "../../src/session/events/A2AObservation.js";

const binding: A2AServerTaskBinding = { projectKey: "/project", sessionId: "session", taskId: "task", contextId: "context", runId: "unstarted" };
const initial = { messageId: "initial", role: "ROLE_USER", parts: [{ text: "work" }] };
const followup = { messageId: "followup", role: "ROLE_USER", taskId: "task", parts: [{ text: "answer" }] };
const code = (expected: A2AServerContinuationError["code"]) => (error: unknown) => error instanceof A2AServerContinuationError && error.code === expected;

test("host policy snapshots configuration and distinguishes permission rejection from execution", async () => {
  const configuration = { kind: "permission" as const, prompt: "Approve this task", ttlMs: 60000 };
  const policy = createA2AServerContinuationPolicy(configuration);
  configuration.prompt = "changed later";
  const wait = policy.produce({ binding, message: initial });
  assert.equal(wait.request.prompt, "Approve this task");
  assert.equal(wait.sourceMessageId, "initial");
  assert.equal(wait.sourceRunId, binding.runId);
  assert.ok(Object.isFrozen(wait.request));
  for (const decision of ["allow", "deny"] as const) {
    assert.deepEqual(await policy.validate({ binding, wait, message: followup,
      metadata: { permissionDecision: { requestId: wait.requestId, decision } } }), { action: decision === "allow" ? "run" : "reject" });
  }
  for (const permissionDecision of [undefined, { requestId: "other", decision: "allow" },
    { requestId: wait.requestId, decision: "allow", remember: true }, { requestId: wait.requestId, decision: "yes" }]) {
    await assert.rejects(policy.validate({ binding, wait, message: followup, metadata: { permissionDecision } }), code("INVALID_TASK_CONTINUATION"));
  }
});

test("input requires actual text and exact task, context, source run and wait lifetime", async () => {
  const policy = createA2AServerContinuationPolicy({ kind: "input", prompt: "Provide input" });
  const wait = policy.produce({ binding, message: initial });
  assert.deepEqual(await policy.validate({ binding, wait, message: followup }), { action: "run" });
  for (const message of [{ ...followup, taskId: "other" }, { ...followup, contextId: "other" },
    { ...followup, messageId: initial.messageId }, { ...followup, role: "ROLE_AGENT" },
    { ...followup, parts: [{ text: " " }] }, { ...followup, parts: [{ raw: "file" }] }]) {
    await assert.rejects(policy.validate({ binding, wait, message }), code("INVALID_TASK_CONTINUATION"));
  }
  for (const invalid of [{ ...wait, sourceRunId: "other" }, { ...wait, kind: "auth" as const },
    { ...wait, createdAt: "bad" }, { ...wait, request: { profile: "tool_replay", prompt: "ask" } }]) {
    await assert.rejects(policy.validate({ binding, wait: invalid, message: followup }), code("INVALID_TASK_CONTINUATION"));
  }
  await assert.rejects(policy.validate({ binding, wait: { ...wait,
    createdAt: new Date(Date.now() - 2000).toISOString(), expiresAt: new Date(Date.now() - 1000).toISOString() }, message: followup }), code("TASK_WAIT_EXPIRED"));
  assert.throws(() => policy.produce({ binding, message: { ...initial, contextId: "other" } }), code("INVALID_TASK_CONTINUATION"));
});

test("AUTH needs separate out-of-band proof; Bearer, challenge reference and failed verifier never grant", async () => {
  const secret = "separate-task-credential";
  const policy = createA2AServerContinuationPolicy({ kind: "auth", prompt: "Supply the task credential out of band",
    authVerifier: createA2AServerTaskTokenVerifier(secret) });
  const wait = policy.produce({ binding, message: initial });
  const input = { binding, wait, message: followup, metadata: { challengeId: wait.requestId } };
  for (const authProof of [undefined, "server-bearer", `Bearer ${secret}`, "wrong"]) {
    await assert.rejects(policy.validate({ ...input, authProof }), code("TASK_AUTH_REQUIRED"));
  }
  await assert.rejects(policy.validate({ ...input, metadata: { challengeId: "other" }, authProof: secret }), code("TASK_AUTH_REQUIRED"));
  assert.deepEqual(await policy.validate({ ...input, authProof: secret }), { action: "run" });
  assert.doesNotMatch(JSON.stringify(wait), /separate-task-credential/);
  const throwing = createA2AServerContinuationPolicy({ kind: "auth", prompt: "Authenticate",
    authVerifier() { throw new Error(secret); } });
  await assert.rejects(throwing.validate({ ...input, authProof: secret }), error => {
    assert.ok(code("TASK_AUTH_REQUIRED")(error));
    assert.doesNotMatch(String(error), /separate-task-credential/);
    return true;
  });
});

test("invalid host configuration cannot create a task credential or wait policy", () => {
  assert.throws(() => createA2AServerTaskTokenVerifier(""), code("INVALID_CONTINUATION_POLICY"));
  assert.throws(() => createA2AServerTaskTokenVerifier("line\nbreak"), code("INVALID_CONTINUATION_POLICY"));
  for (const ttlMs of [0, -1, 0.5, Infinity]) {
    assert.throws(() => createA2AServerContinuationPolicy({ kind: "input", prompt: "Input", ttlMs }), code("INVALID_CONTINUATION_POLICY"));
  }
  assert.throws(() => createA2AServerContinuationPolicy({ kind: "auth", prompt: "Auth" }), code("INVALID_CONTINUATION_POLICY"));
});

test("executing input follows the original current run, independently of the initial binding anchor", async () => {
  const policy = createA2AServerContinuationPolicy({ kind: "input", prompt: "Initial admission" });
  const wait = { ...policy.produce({ binding, message: initial }), sourceRunId: "actual-current-run",
    sourceMessageId: "current-run-input", request: { profile: "executing_input", toolName: "request_user_input", toolCallId: "original-tool-call" } };
  const input = { binding, sourceRunId: "actual-current-run", wait, message: followup };
  assert.deepEqual(await validateA2AServerExecutingInputContinuation(input), { action: "run" });
  for (const sourceRunId of [binding.runId, "other-run", ""]) {
    await assert.rejects(validateA2AServerExecutingInputContinuation({ ...input, sourceRunId }), code("INVALID_TASK_CONTINUATION"));
  }
  await assert.rejects(policy.validate({ binding, wait, message: followup }), code("INVALID_TASK_CONTINUATION"));
  await assert.rejects(validateA2AServerExecutingInputContinuation({ ...input,
    wait: policy.produce({ binding, message: initial }), sourceRunId: binding.runId }), code("INVALID_TASK_CONTINUATION"));
});

test("executing input rejects unrelated permissions, missing tool identity, scope errors, empty input and expiry", async () => {
  const wait = { ...createA2AServerContinuationPolicy({ kind: "input", prompt: "Input" }).produce({ binding, message: initial }),
    request: { profile: "executing_input", toolName: "request_user_input", toolCallId: "original-tool-call" } };
  const input = { binding, sourceRunId: binding.runId, wait, message: followup };
  for (const invalid of [{ ...wait, kind: "permission" as const }, { ...wait, kind: "auth" as const },
    { ...wait, request: { ...wait.request, toolName: "write_file" } }, { ...wait, request: { ...wait.request, toolCallId: "" } },
    { ...wait, request: { profile: "executing_input", toolName: "request_user_input" } }]) {
    await assert.rejects(validateA2AServerExecutingInputContinuation({ ...input, wait: invalid }), code("INVALID_TASK_CONTINUATION"));
  }
  for (const message of [{ ...followup, taskId: "other" }, { ...followup, contextId: "other" },
    { ...followup, messageId: initial.messageId }, { ...followup, parts: [{ text: " " }] }]) {
    await assert.rejects(validateA2AServerExecutingInputContinuation({ ...input, message }), code("INVALID_TASK_CONTINUATION"));
  }
  await assert.rejects(validateA2AServerExecutingInputContinuation({ ...input, wait: { ...wait,
    createdAt: new Date(Date.now() - 2000).toISOString(), expiresAt: new Date(Date.now() - 1000).toISOString() } }), code("TASK_WAIT_EXPIRED"));
});

test("executing permission approval admits new text only and denial admits no run", async () => {
  const host = createA2AServerContinuationPolicy({ kind: "permission", prompt: "Approve" });
  const wait = { ...host.produce({ binding, message: initial }), sourceRunId: "current-run",
    request: { profile: "executing_permission", toolName: "write_file", toolCallId: "original-call" } };
  const input = { binding, sourceRunId: "current-run", wait, message: followup,
    metadata: { permissionDecision: { requestId: wait.requestId, decision: "allow" } } };
  assert.deepEqual(await validateA2AServerExecutingPermissionContinuation(input), { action: "run" });
  assert.deepEqual(await validateA2AServerExecutingPermissionContinuation({ ...input, message: { ...followup, parts: [] },
    metadata: { permissionDecision: { requestId: wait.requestId, decision: "deny" } } }), { action: "reject" });
  await assert.rejects(validateA2AServerExecutingPermissionContinuation({ ...input, message: { ...followup, parts: [{ text: " " }] } }), code("INVALID_TASK_CONTINUATION"));
  await assert.rejects(host.validate({ binding, wait, message: followup, metadata: input.metadata }), code("INVALID_TASK_CONTINUATION"));
  await assert.rejects(validateA2AServerExecutingInputContinuation(input), code("INVALID_TASK_CONTINUATION"));
});

test("executing permission cannot use stale decisions, remember grants, other profiles or mismatched scope", async () => {
  const wait = { ...createA2AServerContinuationPolicy({ kind: "permission", prompt: "Approve" }).produce({ binding, message: initial }),
    request: { profile: "executing_permission", toolName: "write_file", toolCallId: "original-call" } };
  const input = { binding, sourceRunId: binding.runId, wait, message: followup,
    metadata: { permissionDecision: { requestId: wait.requestId, decision: "allow" } } };
  for (const permissionDecision of [undefined, { requestId: "stale", decision: "allow" },
    { requestId: wait.requestId, decision: "allow", remember: true }, { requestId: wait.requestId, decision: "invalid" }]) {
    await assert.rejects(validateA2AServerExecutingPermissionContinuation({ ...input, metadata: { permissionDecision } }), code("INVALID_TASK_CONTINUATION"));
  }
  for (const invalid of [{ ...wait, kind: "auth" as const }, { ...wait, request: { ...wait.request, profile: "host_admission" } },
    { ...wait, request: { ...wait.request, toolName: "" } }, { ...wait, request: { ...wait.request, toolCallId: "" } }]) {
    await assert.rejects(validateA2AServerExecutingPermissionContinuation({ ...input, wait: invalid }), code("INVALID_TASK_CONTINUATION"));
  }
  await assert.rejects(validateA2AServerExecutingPermissionContinuation({ ...input, sourceRunId: "other" }), code("INVALID_TASK_CONTINUATION"));
  await assert.rejects(validateA2AServerExecutingPermissionContinuation({ ...input, message: { ...followup, taskId: "other" } }), code("INVALID_TASK_CONTINUATION"));
  await assert.rejects(validateA2AServerExecutingPermissionContinuation({ ...input, message: { ...followup, contextId: "other" } }), code("INVALID_TASK_CONTINUATION"));
  await assert.rejects(validateA2AServerExecutingPermissionContinuation({ ...input, wait: { ...wait,
    createdAt: new Date(Date.now() - 2000).toISOString(), expiresAt: new Date(Date.now() - 1000).toISOString() } }), code("TASK_WAIT_EXPIRED"));
});
