import assert from "node:assert/strict";
import test from "node:test";

import { createDefaultPermissionContext, PermissionRuntime } from "../../src/permission/index.js";
import { createExecuteCodeTool } from "../../src/tool/builtin/executeCode.js";
import { getAskModeViolation } from "../../src/tool/askModeConstraints.js";
import type { PilotDeckToolRuntimeContext } from "../../src/tool/index.js";

function decide(code: string) {
  const context = { cwd: process.cwd(), permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: true }) } as unknown as PilotDeckToolRuntimeContext;
  return new PermissionRuntime().decide(createExecuteCodeTool(), { code }, context, "call-1");
}

for (const code of [
  "import os\nos.system('echo hi')",
  "open('notes.txt', 'w').write('x')",
  "import subprocess\nsubprocess.run(['echo', 'hi'])",
]) {
  test(`execute_code is not treated as read-only: ${code.split("\n").pop()}`, async () => {
    assert.equal(createExecuteCodeTool().isReadOnly({ code }), false);
    assert.notEqual((await decide(code)).type, "allow");
    assert.ok(getAskModeViolation(createExecuteCodeTool(), { code }));
  });
}
