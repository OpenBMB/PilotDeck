import { personalDecision } from "../../src/permission/policy/matchPermissionRule.js";
import { normalizePermissionSettings, permissionSettingsToRuleSet } from "../../src/permission/settings.js";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import {
  createDefaultPermissionContext,
  matchPermissionRule,
  permissionEntryToRule,
  type PermissionRuleBehavior,
} from "../../src/permission/index.js";

function fixture(t: TestContext) {
  const home = mkdtempSync(join(tmpdir(), "pd-file-rules-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const cwd = join(home, "My 项目");
  const folder = join(cwd, "Reports");
  const outside = join(home, "Other");
  mkdirSync(folder, { recursive: true });
  mkdirSync(outside);
  const context = createDefaultPermissionContext({ cwd });
  const matches = (behavior: PermissionRuleBehavior, pattern: string, file_path: string) =>
    matchPermissionRule(permissionEntryToRule("write_file:" + pattern, behavior), "write_file", { file_path }, context);
  return { folder, outside, matches, context };
}

test("folder grants follow the selected root but never extend to linked destinations outside it", t => {
  const { folder, outside, matches } = fixture(t);
  const link = process.platform === "win32" ? "junction" : "dir";
  const nested = join(folder, "Nested");
  mkdirSync(nested);
  symlinkSync(nested, join(folder, "inside"), link);
  symlinkSync(outside, join(folder, "outside"), link);
  for (const pattern of [folder + "/*", join(folder, "*.txt")]) {
    assert.equal(matches("allow", pattern, "Reports/inside/new.txt"), true);
    assert.equal(matches("allow", pattern, "Reports/outside/new.txt"), false);
    assert.equal(matches("allow", pattern, "Reports-other/new.txt"), false);
    for (const behavior of ["ask", "deny"] as const) {
      assert.equal(matches(behavior, pattern, "Reports/outside/new.txt"), true);
      assert.equal(matches(behavior, join(outside, "new.txt"), "Reports/outside/new.txt"), true);
      assert.equal(matches(behavior, outside + "/*", "Reports/outside/new.txt"), true);
    }
  }
});

test("file restrictions respect native case sensitivity and separator semantics", t => {
  const { folder, matches } = fixture(t);
  const file = join(folder, "File.txt");
  writeFileSync(file, "fixture");
  const alias = join(folder, "file.txt");
  for (const behavior of ["ask", "deny"] as const) {
    assert.equal(matches(behavior, file, alias), existsSync(alias));
    if (process.platform === "win32") {
      assert.equal(matches(behavior, file, file.replace(/^[a-z]/i, c => c.toLowerCase())), true);
    }
  }
  assert.equal(matches("allow", folder + "/*", "Reports\\new.txt"), process.platform === "win32");
  assert.equal(matches("allow", folder + "/*", "Reports/..notes/new.txt"), true);
});

test("a file overrides its directory, then project wins a tie across personal scopes", t => {
  const { folder, context } = fixture(t);
  const nested = join(folder, "contracts");
  mkdirSync(nested);
  const file = join(nested, "signed.pdf");
  const rules = permissionSettingsToRuleSet(normalizePermissionSettings({
    disallowedTools: ["write_file", "write_file:" + file],
    allowedTools: ["write_file:" + folder + "/*"],
    reviewTools: ["write_file:" + nested + "/*"],
    projectRules: { project: { askTools: ["write_file:" + nested + "/*"], allowedTools: ["write_file"] } },
  }), "project");
  const decision = (file_path: string) => personalDecision("write_file", { file_path }, { ...context, rules })?.behavior;
  assert.equal(decision(file), "deny");
  assert.equal(decision(join(nested, "draft.pdf")), "ask");
  assert.equal(decision(join(folder, "another.pdf")), "allow");
  assert.equal(decision("another.pdf"), "allow");
});
