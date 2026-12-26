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
  toolName: "bash", input: { command: "pytest -q" },
};
const scope: ReviewScope = { toolCallId: "one", request };
const response = (text: string): CanonicalModelResponse => ({
  role: "assistant", content: [{ type: "text", text }], finishReason: "stop",
});
const approved = response('{"decision":"allow","reason":""}');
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

test("ordinary prompts include full compound commands, MCP and other tools but never grant permission by themselves", () => {
  for (const command of ["pnpm test", "npm run build", "go test ./...", "pytest -q", "pnpm install --frozen-lockfile"]) {
    assert.ok(buildReviewInput({ ...request, input: { command } }), command);
  }
  for (const command of ["pnpm test && echo after", "npm test > out", "npm test \n npm test", "npm test $(pwd)",
    "npm install https://example.org/pkg", "npm run build --prefix=/tmp", "pnpm test --config x",
    "git push", "git reset --hard", "sudo ls", "rm sample", "rg --pre=helper text", "npm test -- --upload"]) {
    assert.deepEqual(buildReviewInput({ ...request, input: { command } })?.action, { command }, command);
  }
  for (const intent of ["", "password=sample", "API_KEY=sample", "a".repeat(6001), "密钥：example"]) {
    assert.equal(buildReviewInput({ ...request, intent }), undefined);
  }
  for (const toolName of ["terminal", "send_attachment", "mcp__example__run", "agent", "task_create"]) {
    assert.ok(buildReviewInput({ ...request, toolName }));
  }
});

test("file reviews identify external and linked destinations without disclosing file contents", async t => {
  const home = await mkdtemp(join(tmpdir(), "review-policy-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const cwd = join(home, "workspace");
  await mkdir(cwd);
  await symlink(home, join(cwd, "outside"), process.platform === "win32" ? "junction" : "dir");
  const file = (file_path: string) => buildReviewInput({ ...request, cwd, toolName: "write_file",
    input: { file_path, content: "PRIVATE BODY", ignored: "PRIVATE ARG" } });
  assert.ok(file("notes.txt"));
  assert.doesNotMatch(JSON.stringify(file("notes.txt")), /PRIVATE/);
  for (const path of [".env.local", ".git/config", ".github/workflows/file", ".ssh/key",
    "permissions.json", "pilotdeck.yaml", "package.json"]) {
    assert.equal((file(path)?.action as { outsideWorkspace: boolean }).outsideWorkspace, false, path);
  }
  for (const path of ["../other", "outside/link"]) {
    const action = file(path)?.action as { outsideWorkspace: boolean; path: string; requestedPath: string };
    assert.equal(action.outsideWorkspace, true);
    assert.equal(action.requestedPath, path);
    assert.ok(action.path.endsWith(path === "../other" ? "other" : "link"));
    assert.doesNotMatch(JSON.stringify(action), /PRIVATE/);
  }
});

test("review URL semantics without disclosing credentials", () => {
  const url = (value: string) => buildReviewInput({ ...request, toolName: "web_fetch", input: { url: value } });
  for (const value of ["http://example.org", "https://localhost", "https://127.0.0.1:8080/health",
    "https://example.org/?q=abc", "https://host.internal/docs", "https://example.org/a%20b#section"]) {
    assert.deepEqual(url(value)?.action, { url: value });
  }
  for (const value of ["https://test:pw@example.org", "https://example.org/?access_token=demo",
    "https://example.org/?%61pi_key=demo", "https://example.org/?sig=secret"]) assert.equal(url(value), undefined);
});

test("mentions and long identifiers are reviewable, credential values are withheld across fields", () => {
  for (const intent of ["test .env", "读取密钥", "create task-20261217.md", "check disk-usage-report.md", "Remove the password field", "Check " + "a".repeat(64)]) {
    assert.equal(buildReviewInput({ ...request, intent })?.userIntent, intent);
  }
  for (const input of [{ command: 'curl -H "Authorization: Bearer sensitive" https://example.org' },
    { nested: { apiKey: "demo" } }, { password: "demo" }, { note: "sk-" + "x".repeat(12) }, { command: "connect --password demo" }]) {
    assert.equal(buildReviewInput({ ...request, toolName: "mcp__test", input }), undefined);
  }
  const input = { url: "https://example.org", headers: { authorization: "Bearer private" }, nested: { body: "private" } };
  const review = buildReviewInput({ ...request, toolName: "mcp__test", input });
  assert.ok(review);
  assert.doesNotMatch(JSON.stringify(review), /private/);
  assert.match(JSON.stringify(review), /omitted/);
});

test("model receives one tool-free request, fixed IDs preserve slashes, decisions never persist", async () => {
  const calls: string[] = [];
  const reviewer = createApprovalReviewer({ modelRef: () => "local/fast/v2", model: { getCapabilities,
    async complete(req, opts) {
      calls.push(req.provider + "/" + req.model);
      assert.equal(req.messages.length, 2);
      assert.equal(req.tools, undefined);
      assert.equal(req.thinking?.enabled, false);
      assert.equal(opts?.requestMaxRetries, 0);
      assert.equal(req.maxOutputTokens, 512);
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
  for (const [decision, expected] of Object.entries({ uncertain: "uncertain", deny: "denied", allow: "approved", risk: "invalid", scope: "invalid" })) {
    const reviewer = createApprovalReviewer({ modelRef: () => "inherit", model: { getCapabilities,
      complete: async () => ({ role: "assistant", finishReason: "tool_call",
        content: [{ type: "tool_call", id: "1", name: "__output__", input: { decision, reason: decision === "allow" ? "" : "Forbidden" } }] }),
    } });
    assert.equal((await reviewer(scope)).reason, expected);
  }
});

test("timeout, abort and capacity limits never convert late answers into approvals", async () => {
  let count = 0;
  const reviewer = createApprovalReviewer({ modelRef: () => undefined, timeoutMs: 35, model: { getCapabilities,
    async complete() { count++; await delay(90); return approved; },
  } });
  const stop = new AbortController();
  const work = [reviewer({ ...scope, signal: stop.signal }), reviewer(scope), reviewer(scope)];
  const queued = new AbortController();
  const fourth = reviewer(scope, queued.signal);
  await new Promise<void>(resolve => setImmediate(resolve));
  queued.abort();
  stop.abort();
  assert.equal((await fourth).reason, "unavailable");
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
