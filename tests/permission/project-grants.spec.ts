import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { before } from "node:test";
import { createDefaultPermissionContext, matchPermissionRule, normalizePermissionSettings, permissionEntryToRule, PermissionRuntime,
  permissionSettingsToRuleSet, readPermissionSettings, writePermissionSettings } from "../../src/permission/index.js";
import { PermissionHistory } from "../../src/gateway/permission/PermissionHistory.js";
import { proposeProjectRules, saveProjectGrant } from "../../src/permission/policy/projectGrants.js";
import { preloadBashParser } from "../../src/tool/builtin/bash/parser.js";
import { classifyBashPermission } from "../../src/tool/builtin/bash/permissions.js";
import type { PilotDeckToolDefinition } from "../../src/tool/index.js";

before(() => preloadBashParser());
const tool: PilotDeckToolDefinition = { name: "bash", description: "Fixture", kind: "custom",
  inputSchema: { type: "object" }, isReadOnly: () => false, isConcurrencySafe: () => false,
  execute: async () => ({ content: [] }),
  checkPermissions: async input => classifyBashPermission((input as { command: string }).command) };
const fixture = (...entries: string[]) => {
  const context = createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: true,
    rules: { allow: entries.map(entry => permissionEntryToRule(entry, "allow")) } });
  context.interactiveAccess = true;
  const decide = async (command: string) => (await new PermissionRuntime().decide(tool, { command }, {
    sessionId: "s", turnId: "t", cwd: context.cwd, permissionMode: context.mode, permissionContext: context,
  }, "call")).type;
  return { context, decide };
};

const weather = 'curl -s "https://example.com/?format=j1" | python3 -c "import json,sys\nprint(json.load(sys.stdin))"; curl -s https://example.com';

test("combine independent grants without shadowing asks, denials or plan constraints", async () => {
  const { context, decide } = fixture("bash:curl:*", "bash:python3:*");
  assert.equal(await decide(weather), "allow");
  assert.equal(await decide(weather + "; pnpm test"), "ask");
  assert.equal(await decide("curl x && python30 test"), "ask");
  assert.equal(await decide("curl x | python3 -c 'print(1)' > result"), "ask");
  assert.equal(await decide("curl x && python3 'oops"), "ask");
  context.rules.ask.push(permissionEntryToRule("bash:python3:*", "ask"));
  assert.equal(await decide(weather), "ask");
  assert.deepEqual(proposeProjectRules("bash", { command: weather }, context), []);
  context.rules.deny.push(permissionEntryToRule("bash:curl:*", "deny"));
  assert.equal(await decide(weather), "deny");
  context.rules.deny = [];
  context.rules.ask = [];
  context.mode = "plan";
  assert.equal(await decide(weather), "deny");
});

test("save only uncovered commands, independently of order and duplicate segments", async t => {
  const home = mkdtempSync(join(tmpdir(), "pd-rules-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const env = { PILOT_HOME: home };
  writePermissionSettings({ allowedTools: ["bash:pnpm test"] }, env);
  const { context, decide } = fixture("bash:pnpm test");
  const command = "git status && pnpm test && npm test && pnpm lint && npm test";
  const entries = proposeProjectRules("bash", { command }, context);
  assert.deepEqual(entries, ["bash:npm test", "bash:pnpm lint"]);
  assert.equal(saveProjectGrant("one", "bash", { command }, context, entries, env), true);
  assert.equal(await decide(command), "allow");
  assert.equal(await decide("pnpm lint --new"), "ask");
  assert.equal(saveProjectGrant("one", "bash", { command }, context, entries, env), true);
  const settings = readPermissionSettings(env);
  assert.deepEqual(settings.projectRules?.one?.allowedTools, entries);
  assert.equal(permissionSettingsToRuleSet(settings, "two").allow.length, 1);
  writePermissionSettings({ askTools: ["bash:pnpm lint"] }, env);
  assert.equal(saveProjectGrant("one", "bash", { command }, context, entries, env), false);
});

test("remembering a background task only grants its command, independent of foreground grants", () => {
  const { context } = fixture("bash:pnpm:*");
  const input = { command: "pnpm test" };
  const entries = proposeProjectRules("task_create", input, context);
  assert.deepEqual(entries, ["task_create:pnpm test"]);
  const rule = permissionEntryToRule(entries[0]!, "allow");
  assert.equal(matchPermissionRule(rule, "task_create", input), true);
  assert.equal(matchPermissionRule(rule, "task_create", { command: "pnpm deploy" }), false);
  assert.equal(matchPermissionRule(rule, "task_create", { command: "pnpm test && pnpm deploy" }), false);
  assert.deepEqual(proposeProjectRules("task_create", { command: "rm -r build" }, context), []);
  const script = proposeProjectRules("task_create", { command: 'python -c "print(1)"' }, context);
  assert.match(script[0]!, /^task_create:sha256:[a-f0-9]{64}$/);
});

test("weather approval cannot grant other scripts or persist their arguments", async () => {
  const { context, decide } = fixture("bash:curl:*");
  assert.equal(await decide(weather), "ask");
  const entries = proposeProjectRules("bash", { command: weather }, context);
  assert.equal(entries.length, 1);
  assert.match(entries[0]!, /^bash:sha256:[a-f0-9]{64}$/);
  context.rules.allow.push(permissionEntryToRule(entries[0]!, "allow"));
  assert.equal(await decide(weather), "allow");
  assert.equal(await decide(weather.replace("print(", "repr(")), "ask");
  assert.equal(await decide("python3 script.py"), "ask");
  for (const command of ["pnpm test &&", "npm test $(pnpm build)", "npm test > log", "sudo npm test"]) {
    assert.deepEqual(proposeProjectRules("bash", { command }, context), []);
  }
  assert.deepEqual(proposeProjectRules("terminal", { terminal_id: "1", command: "pnpm test" }, context), []);
});

test("web grants match an exact hostname and agents match the requested type", () => {
  const { context } = fixture();
  const input = { url: "https://EXAMPLE.com/article?q=private" };
  const entries = proposeProjectRules("web_fetch", input, context);
  assert.deepEqual(entries, ["web_fetch:domain:example.com"]);
  const rule = permissionEntryToRule(entries[0]!, "allow");
  for (const url of ["https://sub.example.com", "https://example.com.other.org", "file:///etc", "bad url"]) {
    assert.equal(matchPermissionRule(rule, "web_fetch", { url }), false);
  }
  const agent = permissionEntryToRule("agent:type:explore", "ask");
  assert.equal(matchPermissionRule(agent, "agent", { subagentType: "explore" }), true);
  assert.equal(matchPermissionRule(agent, "agent", { subagent_type: "plan" }), false);
  assert.equal(matchPermissionRule(agent, "agent", { subagent_type: "explorer" }), true);
  const server = permissionEntryToRule("mcp__reports__*", "allow");
  assert.equal(matchPermissionRule(server, "mcp__reports__fetch"), true);
  assert.equal(matchPermissionRule(server, "mcp__other__fetch"), false);
  assert.deepEqual(proposeProjectRules("mcp__reports__fetch", {}, context), ["mcp__reports__fetch"]);
});

test("exact chains preserve ordering and repeated checks respect changed input", async () => {
  const command = "pnpm build && npm test";
  const { decide } = fixture("bash:" + command);
  assert.equal(await decide(command), "allow");
  assert.equal(await decide("npm test && pnpm build"), "ask");
  assert.equal(await decide(command + "; pnpm lint"), "ask");
  const input = { command: "npm test" };
  const rule = permissionEntryToRule("bash:npm:*", "allow");
  assert.equal(matchPermissionRule(rule, "bash", input), true);
  input.command = "npm test; pnpm lint";
  assert.equal(matchPermissionRule(rule, "bash", input), false);
});
test("notebook and media grants match only the actual destination", () => {
  for (const [name, field] of [["edit_notebook", "notebook_path"], ["save_generated_image", "output_path"],
    ["save_generated_video", "output_path"]] as const) {
    const { context } = fixture();
    const input = { [field]: "work/item", file_path: "other" };
    const entry = name + ":" + join(context.cwd, "work", "item");
    assert.deepEqual(proposeProjectRules(name, input, context), [entry]);
    const rule = permissionEntryToRule(entry, "allow");
    assert.equal(matchPermissionRule(rule, name, input, context), true);
    assert.equal(matchPermissionRule(rule, name, { [field]: "work/other", file_path: "work/item" }, context), false);
    assert.deepEqual(proposeProjectRules(name, { file_path: "work/item" }, context), []);
    context.rules.ask.push(permissionEntryToRule(entry, "ask"));
    assert.deepEqual(proposeProjectRules(name, input, context), []);
  }
});

test("permission suggestions are bounded, project-scoped, deduplicated and omit secrets and scripts", () => {
  const history = new PermissionHistory();
  history.recordApproval("one", ["bash:pnpm lint", "bash:git status:*", "terminal:npm test", "bash:sha256:abc",
    "bash:curl https://example.org", "bash:git status && npm test", "bash:python -c script", "bash:pnpm lint"]);
  history.recordFetch("one", { url: "https://EXAMPLE.org/search?key=private" });
  history.recordFetch("one", { url: "https://me:password@internal.example/" });
  history.recordFetch("two", { url: "https://second.example/" });
  assert.deepEqual(history.suggestions("one"), { bash: ["pnpm lint"], terminal: ["npm test"], domains: ["example.org"] });
  assert.deepEqual(history.suggestions("two").bash, []);
  assert.deepEqual(history.suggestions().domains, ["second.example", "example.org"]);
  for (let i = 0; i < 25; i++) history.recordFetch("two", { url: "https://host" + i + ".example/" });
  assert.equal(history.suggestions("two").domains.length, 12);
  assert.equal(history.suggestions("two").domains[0], "host24.example");
});

test("specific personal rules override broad rules within each literal command", async () => {
  const { context, decide } = fixture("bash:git:*");
  context.rules.ask.push(permissionEntryToRule("bash", "review"), permissionEntryToRule("bash:git push:*", "ask"));
  context.rules.deny.push(permissionEntryToRule("bash:git push --force:*", "deny"));
  assert.equal(await decide("git status"), "allow");
  assert.equal(await decide("git status && git diff"), "allow");
  assert.equal(await decide("git status && git push origin main"), "ask");
  assert.equal(await decide("git status && git push --force origin main"), "deny");
  context.rules.deny.push(permissionEntryToRule("bash", "deny"));
  assert.equal(await decide("git status"), "allow");
  assert.equal(await decide("git status && npm test"), "deny");
  context.rules.deny.push(permissionEntryToRule("bash", "deny", "policy"));
  assert.equal(await decide("git status"), "deny");
});

test("combine review with manual prompts and preserve uncovered segments", async () => {
  const { context } = fixture("bash:git status:*");
  context.rules.ask.push(permissionEntryToRule("bash:npm:*", "review"), permissionEntryToRule("bash:npm publish:*", "ask"));
  const result = async (command: string) => {
    const decision = await new PermissionRuntime().decide(tool, { command }, {
      sessionId: "s", turnId: "t", cwd: context.cwd, permissionMode: context.mode, permissionContext: context,
    }, "call");
    return decision.reason.type === "rule" ? decision.reason.behavior : decision.type;
  };
  assert.equal(await result("git status && npm test"), "ask");
  assert.equal(await result("npm test"), "ask");
  assert.equal(await result("npm test && npm publish"), "ask");
  assert.equal(await result("npm test && pnpm build"), "ask");
  context.mode = "autoReview";
  assert.equal(await result("npm test && pnpm build"), "review");
  assert.equal(await result("git status && npm test"), "review");
  assert.equal(await result("npm test && npm publish"), "ask");
  context.rules.ask.push(permissionEntryToRule("bash", "review"));
  assert.equal(await result("git status"), "allow");
  assert.equal(await result("pwd"), "review");
  context.mode = "default";
  assert.equal(await result("pwd"), "ask");
  assert.equal(await result("git status"), "allow");
  context.mode = "bypassPermissions";
  assert.equal(await result("npm publish"), "allow");
});

test("prefix boundaries and complex commands preserve unrelated restrictions", async () => {
  const { context, decide } = fixture("bash:git:*");
  context.rules.deny.push(permissionEntryToRule("bash:git push:*", "deny"));
  assert.equal(await decide("git pushx"), "allow");
  assert.equal(await decide("git status && git pushx"), "allow");
  context.rules.deny.push(permissionEntryToRule("bash:git status && git log:*", "deny"));
  assert.equal(await decide("git status && git log -1"), "deny");
  context.rules.deny.push(permissionEntryToRule("bash", "deny"));
  context.rules.ask.push(permissionEntryToRule("bash:git status:*", "review"));
  assert.equal(await decide("git status && echo data > output"), "deny");
});

test("command restrictions still apply with environment assignments and adjacent redirection", async () => {
  const { context, decide } = fixture("bash");
  context.rules.deny.push(permissionEntryToRule("bash:git push:*", "deny"));
  context.rules.ask.push(permissionEntryToRule("bash:npm test:*", "ask"));
  assert.equal(await decide("git push>push.log"), "deny");
  assert.equal(await decide("git status && git   push origin main"), "deny");
  assert.equal(await decide("CI=1 npm test"), "ask");
  assert.equal(await decide("CI=1 npm test --silent > log"), "ask");
  assert.equal(await decide("git pushx>push.log"), "allow");
  assert.equal(await decide("echo 'git push'"), "allow");
  // The argument view is only for restrictions, never new grants.
  const exact = fixture("bash:npm test");
  assert.equal(await exact.decide("CI=1 npm test"), "ask");
  assert.equal(await exact.decide("npm test>test.log"), "ask");
});

test("upgrading existing overlapping preferences keeps their old restriction until edited", async () => {
  const { context, decide } = fixture();
  const old = normalizePermissionSettings({ disallowedTools: ["bash"], allowedTools: ["bash:git status"] }, true);
  context.rules = permissionSettingsToRuleSet(old);
  assert.equal(await decide("git status"), "deny");
  const edited = normalizePermissionSettings({ ...old, disallowedTools: [], reviewTools: ["bash"] });
  context.rules = permissionSettingsToRuleSet(edited);
  assert.equal(await decide("git status"), "allow");
  assert.equal(await decide("git diff"), "ask");
});
