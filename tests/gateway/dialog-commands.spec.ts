import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { listCommands } from "../../src/gateway/dialog/commands.js";

async function makeDir(dir: string): Promise<string> {
  await mkdir(dir, { recursive: true });
  return dir;
}

test("listCommands includes builtin skills as /<slug> and preserves project/user override precedence", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-dialog-builtin-skills-"));
  const project = await makeDir(join(root, "project"));
  const home = await makeDir(join(root, "home"));
  const builtinSkills = await makeDir(join(root, "builtin-skills"));
  t.after(() => rm(root, { recursive: true, force: true }));

  await Promise.all([
    writeFile(
      join(await makeDir(join(builtinSkills, "skill-evolve")), "SKILL.md"),
      "---\nname: skill-evolve\ndescription: Builtin skill evolve\n---\nBody\n",
    ),
    writeFile(
      join(await makeDir(join(builtinSkills, "override-me")), "SKILL.md"),
      "---\nname: override-me\ndescription: Builtin version\n---\nBody\n",
    ),
    writeFile(
      join(await makeDir(join(home, "skills", "override-me")), "SKILL.md"),
      "---\nname: override-me\ndescription: User override version\n---\nBody\n",
    ),
  ]);

  const builtinResult = await listCommands(
    { projectKey: project, query: "skill-evolve", limit: 10 },
    home,
    builtinSkills,
  );
  const skillEvolveItem = builtinResult.builtIn.find((item) => item.name === "/skill-evolve");
  assert.equal(skillEvolveItem?.type, "skill");
  assert.equal(skillEvolveItem?.description, "Builtin skill evolve");

  const overrideResult = await listCommands(
    { projectKey: project, query: "override-me", limit: 10 },
    home,
    builtinSkills,
  );
  assert.equal(
    overrideResult.custom.find((item) => item.name === "/override-me")?.description,
    "User override version",
  );
  assert.equal(
    overrideResult.builtIn.find((item) => item.name === "/override-me"),
    undefined,
  );
});
