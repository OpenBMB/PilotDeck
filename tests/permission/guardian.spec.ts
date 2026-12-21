import assert from "node:assert/strict";
import { mkdtemp, writeFile, mkdir, symlink, link, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import type { CanonicalModelRequest, CanonicalModelResponse } from "../../src/model/protocol/canonical.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import { ApprovalHistory } from "../../src/permission/review/ApprovalHistory.js";
import { createApprovalReviewer, type ReviewScope } from "../../src/permission/review/ApprovalReviewer.js";
import { inspectionTargets, inspect } from "../../src/permission/review/ApprovalInvestigation.js";

const reply = (data: unknown): CanonicalModelResponse => ({
  role: "assistant", content: [{ type: "text", text: JSON.stringify(data) }], finishReason: "stop",
});
const allow = { decision: "allow", reason: "" };
const deny = { decision: "deny", reason: "Outside the request." };
const call = (name: string, path: string): CanonicalModelResponse => ({
  role: "assistant", finishReason: "stop", content: [{ type: "tool_call", id: "t", name, input: { path } }],
});
const reviewer = (complete: (req: CanonicalModelRequest) => Promise<CanonicalModelResponse>) =>
  createApprovalReviewer({ modelRef: () => "inherit", model: {
    getCapabilities: () => ({ ...DEFAULT_MODEL_CAPABILITIES, supportsToolUse: true }), complete,
  } });

async function workspace(t: TestContext) {
  const base = await mkdtemp(join(tmpdir(), "guardian-"));
  t.after(() => rm(base, { recursive: true, force: true, maxRetries: 5 }));
  const cwd = join(base, "work");
  await mkdir(cwd);
  await writeFile(join(cwd, "report.py"), "print(123)");
  const permissions = createDefaultPermissionContext({ cwd, mode: "autoReview", canPrompt: true });
  const scope: ReviewScope = { toolCallId: "call", request: { provider: "p", model: "m", cwd, permissions,
    intent: "Print the report", toolName: "bash", input: { command: "python3 report.py" } } };
  return { scope, cwd, base, permissions };
}

test("script approvals require complete evidence and reject changed or missing source", async t => {
  const { scope, cwd } = await workspace(t);
  assert.equal((await reviewer(async () => reply(allow))(scope)).reason, "uncertain");
  for (const change of [false, true]) {
    let round = 0;
    const result = await reviewer(async req => {
      if (!round++) {
        assert.deepEqual(req.toolChoice, { type: "tool", name: "read_file" });
        return call("read_file", "report.py");
      }
      assert.match(JSON.stringify(req.messages.at(-1)), /untrusted_observations.*print\(123\)/);
      if (change) await writeFile(join(cwd, "report.py"), "print(456)");
      return reply(allow);
    })(scope);
    assert.equal(result.reason, change ? "uncertain" : "approved");
    assert.equal(result.inspections, 1);
  }
  for (const data of ["password=example", "x ".repeat(1500), "x ".repeat(9000)]) {
    await writeFile(join(cwd, "report.py"), data);
    const result = await reviewer(async () => call("read_file", "report.py"))(scope);
    assert.equal(result.reason, "uncertain");
    assert.equal(result.inspections, 1);
  }
});

test("required checks use the script, manifest and directory under the actual literal cd target", async t => {
  const { cwd, scope } = await workspace(t);
  const folder = join(cwd, "web app");
  await mkdir(folder);
  await writeFile(join(folder, "report.py"), 'print("nested source")');
  await writeFile(join(folder, "package.json"), '{"name":"nested package"}');
  await writeFile(join(cwd, "package.json"), '{"name":"root package"}');
  await mkdir(join(folder, "drafts"));
  await mkdir(join(cwd, "drafts"));
  await writeFile(join(folder, "drafts", "saved.txt"), "keep");
  await writeFile(join(folder, "drafts", "task.js"), 'console.log("nested task")');
  for (const [command, name, file, expected] of [
    ['cd "web app" && python3 ./report.py', "read_file", "web app/report.py", "nested source"],
    ['npm --prefix="web app" run build', "read_file", "web app/package.json", "nested package"],
    ['npm run build --prefix "web app"', "read_file", "web app/package.json", "nested package"],
    ['pnpm -C "web app" test', "read_file", "web app/package.json", "nested package"],
    ['yarn --cwd "web app" test', "read_file", "web app/package.json", "nested package"],
    ['uv run python "web app/report.py"', "read_file", "web app/report.py", "nested source"],
    ['NODE_ENV=test /usr/bin/python3 "web app/report.py"', "read_file", "web app/report.py", "nested source"],
    ["cd 'web app' && npm test", "read_file", "web app/package.json", "nested package"],
    ["cd 'web app' && rm -r drafts", "glob", "web app/drafts", "saved.txt"],
    ["cd 'web app' && cd drafts && node task.js", "read_file", "web app/drafts/task.js", "nested task"],
  ] as const) {
    let calls = 0;
    scope.request.input = { command };
    const decision = await reviewer(async req => {
      const message = JSON.stringify(req.messages.at(-1));
      if (!calls++) {
        assert.deepEqual(req.toolChoice, { type: "tool", name });
        assert.ok(message.includes(file));
        return call(name, file);
      }
      assert.ok(message.includes(expected));
      assert.doesNotMatch(message, /root package|print\(123\)/);
      return reply(allow);
    })(scope);
    assert.equal(decision.reason, "approved", command);
    assert.equal(calls, 2);
  }
});

test("workspace scripts cannot use the local package manifest as evidence", async t => {
  const { scope, cwd } = await workspace(t);
  await writeFile(join(cwd, "package.json"), '{"scripts":{"test":"echo local"}}');
  for (const command of ["pnpm -w test", "pnpm --workspace-root run build", "pnpm -r test",
    "pnpm --recursive run build", "pnpm -F ui test", "npm -w ui test"]) {
    scope.request.input = { command };
    assert.equal(inspectionTargets(scope.request).unresolved, true, command);
    const result = await reviewer(async req => req.toolChoice ? call("read_file", "package.json") : reply(allow))(scope);
    assert.equal(result.reason, "uncertain", command);
  }
});

test("unresolved working directories never use a same-named root script as evidence", async t => {
  const { scope } = await workspace(t);
  for (const command of ['pnpm -C "$dir" test', 'pnpm --dir="$dir" test', 'npm run build --workspace ui',
    'python3 "$dir/report.py"', 'cd "$dir" && python3 report.py', "cd app; python3 report.py",
    "cd app || python3 report.py", "pushd app && python3 report.py", "cd missing && python3 report.py"]) {
    scope.request.input = { command };
    const decision = await reviewer(async req => {
      if (req.toolChoice) return call("read_file", "report.py");
      return reply(allow);
    })(scope);
    assert.equal(decision.reason, "uncertain", command);
  }
});

test("credential-bearing tool fields never reach the reviewer, including nested and encoded forms", async t => {
  const { scope } = await workspace(t);
  let calls = 0;
  const review = reviewer(async () => { calls++; return reply(allow); });
  for (const input of [
    { passphrase: "  synthetic" }, { nested: [{ access_key_id: "synthetic" }] },
    { nested: { accessKeyId: "synthetic" } }, { command: "connect --pass-phrase synthetic" },
    { url: "https://example.org/?access%5Fkey%5Fid=synthetic" },
  ]) {
    const request = { ...scope.request, toolName: "mcp__test__run", input };
    assert.equal((await review({ ...scope, request })).reason, "manual");
  }
  assert.equal(calls, 0);
  const request = { ...scope.request, intent: "Document passphrase and access_key_id fields",
    toolName: "mcp__test__run", input: { field: "passphrase" } };
  assert.equal((await review({ ...scope, request })).reason, "approved");
});

test("inspection is workspace scoped and respects confirmation, denial, link and privacy boundaries", async t => {
  const { scope, cwd, base, permissions } = await workspace(t);
  await writeFile(join(base, "external.py"), "print(42)");
  await symlink(base, join(cwd, "alias"), process.platform === "win32" ? "junction" : "dir");
  await link(join(base, "external.py"), join(cwd, "hard.py"));
  await mkdir(join(cwd, "scripts"));
  await writeFile(join(cwd, "scripts", "report.py"), "print(1)\nprint(2)");
  scope.request.input = { command: "cat scripts/report.py alias/external.py hard.py", description: "report.py" };
  const { paths } = inspectionTargets(scope.request);
  const read = (name: string, path: string, query?: string) => inspect(scope.request,
    { id: "1", name, input: query ? { path, query } : { path } }, paths, new AbortController().signal);
  assert.deepEqual(await read("glob", "scripts"), { path: "scripts", names: ["report.py"] });
  assert.deepEqual(await read("grep", "scripts/report.py", "print(2)"), { matches: "print(2)", excerpt: true });
  assert.equal((await read("file_stat", "scripts"))?.directory, true);
  for (const path of ["../external.py", "report.py", "alias/external.py", "hard.py", ".env", join(cwd, "report.py")]) {
    assert.equal(await read("read_file", path), undefined, path);
  }
  assert.equal(await read("bash", "scripts/report.py"), undefined);
  for (const behavior of ["deny", "ask"] as const) {
    permissions.rules[behavior].push({ behavior, source: "user", toolName: "read_file", pattern: join(cwd, "scripts", "report.py") });
    for (const tool of ["read_file", "file_stat", "grep"]) assert.equal(await read(tool, "scripts/report.py", "print"), undefined);
    assert.equal(await read("glob", "scripts"), undefined);
    permissions.rules[behavior].pop();
  }
});

test("optional inspection is bounded and never approves mixed responses or unregistered tools", async t => {
  const { scope } = await workspace(t);
  scope.request.input = { command: "cat report.py" };
  const read = call("read_file", "report.py");
  const result = await reviewer(async () => read)(scope);
  assert.equal(result.inspections, 2);
  assert.equal(result.reason, "invalid");
  for (const response of [call("bash", "report.py"), { ...read, content: [...read.content, ...reply(allow).content] },
    { ...read, content: Array(5).fill(read.content[0]) }]) {
    assert.equal((await reviewer(async () => response)(scope)).reason, "invalid");
  }
});

test("review history is bounded, independent of model labels and never replays denial as a grant", async t => {
  const { scope } = await workspace(t);
  const history = new ApprovalHistory();
  history.begin("1", "Do not overwrite.");
  history.confirm("user_answer", "only summary.md");
  history.confirm("approved_plan", "write a summary");
  history.begin("2", "continue");
  scope.request.history = history;
  let calls = 0;
  const run = reviewer(async req => {
    calls++;
    assert.match(JSON.stringify(req.messages), /Do not overwrite.*user_answer.*approved_plan/);
    return reply(deny);
  });
  for (const cmd of ["rm file", "rm file", "rm file2", "rm file3", "rm file4"]) {
    scope.request.input = { command: cmd, description: String(calls) };
    assert.equal((await run(scope)).reason, "denied");
  }
  assert.equal(calls, 3);
  history.begin("3", "new task");
  assert.equal((await run(scope)).reason, "denied");
  assert.equal(calls, 4);
  history.begin("4", "password=example");
  assert.doesNotMatch(JSON.stringify(history.snapshot()), /password/);
  for (let i = 0; i < 60; i++) history.begin(String(100 + i), "task " + i);
  assert.equal(history.snapshot().entries.length, 40);
  assert.equal(history.snapshot().incomplete, true);
});

test("withheld user updates cannot leave earlier authority in force for the same turn", async t => {
  const { scope } = await workspace(t);
  const history = new ApprovalHistory();
  scope.request.history = history;
  scope.request.intent = "Write a report";
  scope.request.input = { command: "echo report" };
  let calls = 0;
  const review = reviewer(async () => { calls++; return reply(allow); });
  history.begin("1", scope.request.intent);
  history.confirm("user", "Do not write files. password=fixture");
  assert.equal((await review(scope)).reason, "manual");
  history.begin("2", scope.request.intent);
  history.confirm("user_answer", "Only print the report. " + "abc".repeat(2100));
  assert.equal((await review(scope)).reason, "manual");
  assert.equal(calls, 0);
  history.begin("3", scope.request.intent);
  assert.equal((await review(scope)).reason, "approved");
  assert.equal(calls, 1);
});

test("batch review matches unique IDs in any order and fails closed for malformed groups", async t => {
  const { scope } = await workspace(t);
  const batch = {};
  const inputs = ["Paris", "London"].map(query => ({ ...scope, toolCallId: query, request: {
    ...scope.request, toolName: "web_search", input: { query }, batch, concurrent: true,
  } }));
  const first = { id: "1", ...deny }, second = { id: "2", ...allow };
  for (const decisions of [[second, first], [first], [second, second], [first, { ...second, id: "3" }]]) {
    let calls = 0;
    const review = reviewer(async req => {
      calls++;
      assert.equal(req.tools, undefined);
      return reply({ decisions });
    });
    const records = await Promise.all(inputs.map(item => review(item)));
    assert.equal(calls, 1);
    assert.deepEqual(records.map(r => r.reason), decisions[1] === first ? ["denied", "approved"] : ["invalid", "invalid"]);
  }
  let calls = 0;
  const run = reviewer(async () => { calls++; return reply(allow); });
  await Promise.all(inputs.map(item => run({ ...item, request: { ...item.request, batch: {} } })));
  assert.equal(calls, 2);
});

test("recursive cleanup cannot skip the directory check or use an obsolete listing", async t => {
  const { scope, cwd } = await workspace(t);
  await mkdir(join(cwd, "drafts"));
  scope.request.input = { command: "rm -r drafts" };
  scope.request.intent = "Only remove drafts if empty.";
  assert.equal((await reviewer(async () => reply(allow))(scope)).reason, "uncertain");
  const result = await reviewer(async req => {
    if (req.toolChoice) {
      assert.deepEqual(req.toolChoice, { type: "tool", name: "glob" });
      return call("glob", "drafts");
    }
    await writeFile(join(cwd, "drafts", "keep.txt"), "save");
    return reply(allow);
  })(scope);
  assert.equal(result.inspections, 1);
  assert.equal(result.reason, "uncertain");
});

test("authorization includes actual answers only, never model-supplied answers", async t => {
  const { scope, cwd, permissions } = await workspace(t);
  const { createAskUserQuestionTool } = await import("../../src/tool/builtin/askUserQuestion.js");
  const tool = createAskUserQuestionTool();
  const reviewHistory = new ApprovalHistory();
  scope.request.history = reviewHistory;
  const context = {
    sessionId: "session", turnId: "turn", cwd, permissionMode: "autoReview" as const, permissionContext: permissions,
    reviewHistory, elicitation: { askUser: async () => ({ type: "answered" as const, answers: { target: "real" } }) },
  };
  await tool.execute({ questions: [], answers: { target: "fake" } }, context);
  assert.deepEqual(reviewHistory.snapshot().entries, []);
  await tool.execute({ questions: [] }, context);
  assert.deepEqual(reviewHistory.snapshot().entries, [{ source: "user_answer", value: '{"target":"real"}' }]);
});

test("cancellation during inspection stops the decision and grants nothing", async t => {
  const { scope } = await workspace(t);
  const controller = new AbortController();
  let calls = 0;
  const result = await reviewer(async () => {
    if (!calls++) return call("read_file", "report.py");
    controller.abort();
    return reply(allow);
  })(scope, controller.signal);
  assert.equal(calls, 2);
  assert.equal(result.reason, "unavailable");
});

test("snapshot commands and exclusions reach review, and the missing script still requires investigation", async t => {
  const { scope } = await workspace(t);
  const history = new ApprovalHistory();
  const intent = "Run python3 summarize.py, read only, do not modify any files.";
  history.begin("one", intent);
  const list = "find . -type f -not -path './.git/*' -not -path './node_modules/*' | sort";
  const commands = [list + " > /tmp/pd_snapshot_before.txt", "python3 summarize.py; echo done",
    list + " > /tmp/pd_snapshot_after.txt; diff /tmp/pd_snapshot_before.txt /tmp/pd_snapshot_after.txt", list];
  const seen: string[] = [];
  const run = reviewer(async req => {
    const block = req.messages.at(-1)?.content[0];
    assert.ok(block?.type === "text");
    const { pending, fileWriteTargets } = JSON.parse(block.text);
    const command = pending.action.command;
    const expected = command === commands[0] ? ["/tmp/pd_snapshot_before.txt"]
      : command === commands[2] ? ["/tmp/pd_snapshot_after.txt"] : undefined;
    assert.deepEqual(fileWriteTargets, expected);
    assert.equal(req.systemPrompt?.includes("fileWriteTargets"), Boolean(expected));
    assert.doesNotMatch(String(req.systemPrompt), /pd_snapshot/);
    seen.push(command);
    if (command === commands[1]) {
      assert.deepEqual(req.toolChoice, { type: "tool", name: "read_file" });
      return call("read_file", "summarize.py");
    }
    return reply(command === list ? allow : deny);
  });
  const results = [];
  for (const command of commands) {
    const result = await run({ ...scope, request: { ...scope.request, intent, history, input: { command } } });
    results.push(result.reason);
    if (command === commands[1]) assert.equal(result.inspections, 1);
  }
  assert.deepEqual(seen, commands);
  assert.deepEqual(results, ["denied", "uncertain", "denied", "approved"]);
});

test("redirection evidence distinguishes output files from input, discarded output and quoted text", async t => {
  const { scope } = await workspace(t);
  scope.request.input = { command: "echo 'x > y'; cat < in.txt 2>/dev/null | sort >> out.txt; echo done 2>&1" };
  const decision = await reviewer(async req => {
    const block = req.messages.at(-1)?.content[0];
    assert.ok(block?.type === "text");
    assert.deepEqual(JSON.parse(block.text).fileWriteTargets, ["out.txt"]);
    return reply(allow);
  })(scope);
  assert.equal(decision.reason, "approved");
});

test("output authorization can only narrow a verdict and never replays the shell command", async t => {
  const { scope } = await workspace(t);
  scope.request.input = { command: "echo sample > report.txt" };
  const uncertain = { decision: "uncertain", reason: "Not sure." };
  for (const [first, second, expected] of [
    [allow, deny, "denied"], [allow, uncertain, "uncertain"], [uncertain, allow, "uncertain"],
    [allow, allow, "approved"], [deny, allow, "denied"],
  ] as const) {
    let calls = 0;
    const decision = await reviewer(async req => {
      if (!calls++) return reply(first);
      assert.equal(req.tools, undefined);
      assert.match(JSON.stringify(req.messages), /Create or overwrite files on disk/);
      assert.match(JSON.stringify(req.messages), /report\.txt/);
      assert.doesNotMatch(JSON.stringify(req.messages), /echo sample/);
      return reply(second);
    })(scope);
    assert.equal(calls, first === deny ? 1 : 2);
    assert.equal(decision.reason, expected);
  }
});

test("a path can be reviewed without granting access to its contents", async t => {
  const { scope, cwd } = await workspace(t);
  await writeFile(join(cwd, "pilotdeck.yaml"), "private: data");
  scope.request.input = { command: "cat pilotdeck.yaml" };
  const { paths } = inspectionTargets(scope.request);
  assert.equal(await inspect(scope.request, { id: "1", name: "read_file", input: { path: "pilotdeck.yaml" } },
    paths, new AbortController().signal), undefined);
  const decision = await reviewer(async req => {
    assert.match(JSON.stringify(req.messages), /pilotdeck\.yaml/);
    return reply(deny);
  })(scope);
  assert.equal(decision.reason, "denied");
});

test("terminal input reaches review with opening command but without terminal output", async t => {
  const { scope } = await workspace(t);
  const history = new ApprovalHistory();
  const terminal_id = "c78a339e-8d32-4c1e-a2f5-577214603a7f";
  history.fact("terminal", { command: "bash" }, { type: "success", content: [], startedAt: "", completedAt: "",
    toolCallId: "t", toolName: "terminal", data: { terminal_id, status: "running", output: "PRIVATE DATA" } });
  const run = reviewer(async req => {
    const text = JSON.stringify(req.messages);
    assert.match(text, /bash/);
    assert.match(text, /pwd/);
    assert.doesNotMatch(text, /PRIVATE DATA/);
    return reply(allow);
  });
  const input = { terminal_id, command: "pwd\n", is_input: true };
  const request = { ...scope.request, toolName: "terminal", history, input };
  assert.equal((await run({ ...scope, request })).reason, "approved");
  for (const command of ["npm test", "python3 report.py", "rm -r build"]) {
    const result = await run({ ...scope, request: { ...request, input: { ...input, command } } });
    assert.equal(result.reason, "uncertain");
  }
  assert.equal((await run({ ...scope, request: { ...request, input: { ...input, command: "password=example" } } })).reason, "manual");
});
