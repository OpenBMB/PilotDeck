import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { A2AServerScopeError, createA2AServerScope } from "../../src/permission/A2AServerScope.js";

const token = "D-test-credential";
const denied = (code: A2AServerScopeError["code"]) => (error: unknown) =>
  error instanceof A2AServerScopeError && error.code === code && !error.message.includes(token);

test("server scope authenticates before project or skill and binds a fixed host scope", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-D-scope-"));
  try {
    const project = join(root, "project");
    const outside = join(root, "outside");
    await mkdir(project);
    await mkdir(outside);
    await symlink(project, join(root, "alias"));
    await symlink(outside, join(project, "external"));
    const config = { token, projectRoot: project, skills: ["inspect"] };
    const scope = await createA2AServerScope(config);
    config.skills.push("write");
    config.token = "changed";
    config.projectRoot = outside;
    for (const authorization of [undefined, "", "Bearer wrong", token, `bearer ${token}`]) {
      await assert.rejects(scope.authorize({ authorization, projectRoot: outside, skillIds: ["write"] }), denied("UNAUTHENTICATED"));
    }
    const authorization = `Bearer ${token}`;
    await scope.authorize({ authorization });
    await scope.authorize({ authorization, projectRoot: join(root, "alias"), skillIds: ["inspect"] });
    for (const projectRoot of [outside, join(project, "external"), join(root, "missing"), "project"]) {
      await assert.rejects(scope.authorize({ authorization, projectRoot }), denied("PROJECT_SCOPE_DENIED"));
    }
    for (const skillIds of [["write"], ["*"], ["inspect", "write"], [" inspect "]]) {
      await assert.rejects(scope.authorize({ authorization, skillIds }), denied("SKILL_SCOPE_DENIED"));
    }
    assert.deepEqual(scope.skills, ["inspect"]);
    assert.equal(Object.isFrozen(scope.skills), true);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("server scope requires explicit valid configuration", async () => {
  for (const config of [
    undefined, {}, { token: "", projectRoot: tmpdir(), skills: [] },
    { token: "bad\ncredential", projectRoot: tmpdir(), skills: [] },
    { token, projectRoot: ".", skills: [] },
    { token, projectRoot: "/not-a-pilotdeck-project", skills: [] },
    { token, projectRoot: tmpdir(), skills: [" "] },
  ]) {
    await assert.rejects(createA2AServerScope(config as never), denied("INVALID_SERVER_SCOPE"));
  }
  const scope = await createA2AServerScope({ token, projectRoot: tmpdir(), skills: [] });
  await assert.rejects(scope.authorize({ authorization: `Bearer ${token}`, skillIds: ["inspect"] }), denied("SKILL_SCOPE_DENIED"));
});
