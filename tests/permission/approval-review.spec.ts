import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { before } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import type { CanonicalModelResponse } from "../../src/model/protocol/canonical.js";
import { createDefaultPermissionContext, PermissionRuntime } from "../../src/permission/index.js";
import { buildReviewInput } from "../../src/permission/review/ApprovalPolicy.js";
import { createApprovalReviewer, type ReviewScope } from "../../src/permission/review/ApprovalReviewer.js";
import { preloadBashParser } from "../../src/tool/builtin/bash/parser.js";
import { classifyBashPermission } from "../../src/tool/builtin/bash/permissions.js";
import type { PilotDeckToolDefinition, PilotDeckToolRuntimeContext } from "../../src/tool/index.js";

before(preloadBashParser);
const request = {
  intent: "Run the project tests", cwd: process.cwd(), provider: "fixture", model: "main",
  toolName: "bash", input: { command: "pnpm test" },
};
const scope: ReviewScope = { toolCallId: "one", request };
const response = (text: string): CanonicalModelResponse => ({
  role: "assistant", content: [{ type: "text", text }], finishReason: "stop",
});
const approved = response('{"decision":"approved"}');
const getCapabilities = () => DEFAULT_MODEL_CAPABILITIES;

test("local searches need no review, flags that run programs and output redirects still ask", () => {
  for (const command of ["rg -n term src", "grep -in text README.md", "rg --files", "git status", "ls"]) {
    assert.equal(classifyBashPermission(command).type, "passthrough", command);
  }
  for (const command of ["rg --pre tool text", "rg text > result", "grep text ../other", "rg $PATTERN",
    "rg text && pnpm test", "grep -f file", "rg --pre=tool term", "rg term .env", "rg . ~/.ssh"]) {
    assert.equal(classifyBashPermission(command).type, "ask", command);
  }
});

test("only known project invocations may reach the model, regardless of the user's instructions", () => {
  for (const command of ["pnpm test", "npm run build", "go test ./...", "pytest -q", "pnpm install --frozen-lockfile"]) {
    assert.ok(buildReviewInput({ ...request, input: { command } }), command);
  }
  for (const command of ["pnpm test && echo after", "npm test > out", "npm test \n npm test", "npm test $(pwd)",
    "npm install https://example.org/pkg", "npm run build --prefix=/tmp", "pnpm test --config x",
    "git push", "git reset --hard", "sudo ls", "rm sample", "rg --pre=helper text", "npm test -- --upload"]) {
    assert.equal(buildReviewInput({ ...request, input: { command } }), undefined, command);
  }
  for (const intent of ["", "test .env", "password=sample", "API_KEY=sample", "a".repeat(1300), "读取密钥"]) {
    assert.equal(buildReviewInput({ ...request, intent }), undefined);
  }
  for (const toolName of ["terminal", "send_attachment", "mcp__example__run", "agent", "task_create"]) {
    assert.equal(buildReviewInput({ ...request, toolName }), undefined);
  }
});

test("review envelopes exclude file bodies, external paths, symlink escapes and credential URLs", async t => {
  const home = await mkdtemp(join(tmpdir(), "review-policy-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const cwd = join(home, "workspace");
  await mkdir(cwd);
  await symlink(home, join(cwd, "outside"), process.platform === "win32" ? "junction" : "dir");
  const file = (file_path: string) => buildReviewInput({ ...request, cwd, toolName: "write_file",
    input: { file_path, content: "PRIVATE BODY", ignored: "PRIVATE ARG" } });
  assert.ok(file("notes.txt"));
  assert.doesNotMatch(JSON.stringify(file("notes.txt")), /PRIVATE/);
  for (const path of ["../other", ".env.local", ".git/config", ".github/workflows/file", ".ssh/key",
    "outside/link", "permissions.json", "pilotdeck.yaml", "package.json"]) assert.equal(file(path), undefined, path);
  const url = (value: string) => buildReviewInput({ ...request, toolName: "web_fetch", input: { url: value } });
  assert.ok(url("https://example.org/guide"));
  for (const value of ["http://example.org", "https://localhost", "https://127.0.0.1",
    "https://test:pw@example.org", "https://example.org/?q=abc", "https://host.internal/docs"]) {
    assert.equal(url(value), undefined, value);
  }
});

test("model receives one tool-free request, fixed IDs preserve slashes, decisions never persist", async () => {
  const calls: string[] = [];
  const reviewer = createApprovalReviewer({ modelRef: () => "local/fast/v2", model: { getCapabilities,
    async complete(req, opts) {
      calls.push(req.provider + "/" + req.model);
      assert.equal(req.messages.length, 1);
      assert.equal(req.tools, undefined);
      assert.equal(req.thinking?.enabled, false);
      assert.equal(opts?.requestMaxRetries, 0);
      assert.equal(req.maxOutputTokens, 128);
      return approved;
    },
  } });
  for (let i = 0; i < 2; i++) assert.equal((await reviewer(scope)).reason, "approved");
  assert.deepEqual(calls, ["local/fast/v2", "local/fast/v2"]);
});

test("ambiguous model output, extra fields and incomplete JSON cannot approve", async () => {
  for (const reply of [response("yes"), response('{"decision":"approved","extra":true}'),
    response('{"decision":"allow"}'), { ...approved, finishReason: "length" as const },
    { ...approved, finishReason: "tool_call" as const },
    { ...approved, content: [...approved.content, ...approved.content] }]) {
    const reviewer = createApprovalReviewer({ modelRef: () => undefined, model: { getCapabilities, complete: async () => reply } });
    assert.equal((await reviewer(scope)).reason, "invalid");
  }
  for (const decision of ["uncertain", "risk", "scope", "approved"]) {
    const reviewer = createApprovalReviewer({ modelRef: () => "inherit", model: { getCapabilities,
      complete: async () => ({ role: "assistant", finishReason: "tool_call",
        content: [{ type: "tool_call", id: "1", name: "__output__", input: { decision } }] }),
    } });
    assert.equal((await reviewer(scope)).reason, decision);
  }
});

test("timeout, abort and capacity limits never convert late answers into approvals", async () => {
  let count = 0;
  const reviewer = createApprovalReviewer({ modelRef: () => undefined, timeoutMs: 35, model: { getCapabilities,
    async complete() { count++; await delay(90); return approved; },
  } });
  const stop = new AbortController();
  const work = [reviewer({ ...scope, signal: stop.signal }), reviewer(scope), reviewer(scope)];
  assert.equal((await reviewer(scope)).reason, "manual");
  stop.abort();
  assert.deepEqual((await Promise.all(work)).map(v => v.reason), ["unavailable", "timeout", "timeout"]);
  assert.equal(count, 3);
  assert.equal((await reviewer(scope, AbortSignal.abort())).reason, "unavailable");
  assert.equal(count, 3);
});

test("interactive full access ignores personal rules but respects policy and hard tool safety", async () => {
  const runtime = new PermissionRuntime();
  const tool: PilotDeckToolDefinition = { name: "bash", description: "Fixture", kind: "custom",
    inputSchema: { type: "object" }, isReadOnly: () => false, isConcurrencySafe: () => false,
    execute: async () => ({ content: [] }),
    checkPermissions: async input => classifyBashPermission((input as { command: string }).command) };
  const ctx: PilotDeckToolRuntimeContext = {
    sessionId: "s", turnId: "t", cwd: request.cwd, permissionMode: "bypassPermissions",
    permissionContext: { ...createDefaultPermissionContext({ cwd: request.cwd, canPrompt: true, mode: "bypassPermissions" }),
      interactiveAccess: true },
  };
  const decide = async (command: string) => (await runtime.decide(tool, { command }, ctx, "call")).type;
  ctx.permissionContext.rules.deny.push({ source: "user", behavior: "deny", toolName: "bash" });
  assert.equal(await decide("pnpm test"), "allow");
  assert.equal(await decide("mkfs /dev/example"), "deny");
  ctx.permissionContext.rules.deny.push({ source: "policy", behavior: "deny", toolName: "bash" });
  assert.equal(await decide("pnpm test"), "deny");
  ctx.permissionContext.rules.deny = [];
  ctx.permissionContext.mode = "autoReview";
  ctx.permissionContext.rules.allow.push({ source: "user", behavior: "allow", toolName: "bash" });
  assert.equal(await decide("mkfs /dev/example"), "deny");
  ctx.permissionContext.rules.ask.push({ source: "user", behavior: "ask", toolName: "bash" });
  assert.equal(await decide("pnpm test"), "ask");
  ctx.permissionContext.rules.ask = [];
  ctx.permissionContext.mode = "plan";
  assert.equal(await decide("pnpm test"), "deny");
});
