import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { loadLoopPlugins, resolveLoopPlugins } from "../../src/agent/loop/plugins/loader.js";
import { getPilotExtensionPaths } from "../../src/pilot/paths.js";

test("selected local Loop plugin uses the complete project package over the same global name", async t => {
  const root = await mkdtemp("/tmp/E-loop-source-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const pilotHome = join(root, "home");
  const paths = getPilotExtensionPaths(root, pilotHome);
  for (const [parent, version, source] of [[paths.globalPluginsDir, "1.0.0", "global"], [paths.projectPluginsDir, "2.0.0", "project"]]) {
    const folder = join(parent, "same");
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, "plugin.json"), JSON.stringify({ name: "same", version, agentLoop: { apiVersion: 2, entry: "./index.mjs" } }));
    await writeFile(join(folder, "index.mjs"), `export default { id: 'same', apiVersion: 2, create: () => ({ selectedSource: '${source}' }) };\n`);
  }
  const config = { plugins: [{ id: "same" }] };
  const selected = await resolveLoopPlugins(config, root, pilotHome);
  assert.equal(selected.length, 1);
  assert.equal(selected[0].version, "2.0.0");
  assert.equal(selected[0].entry, join(paths.projectPluginsDir, "same/index.mjs"));
  // Loader resolves PILOT_HOME at call time; restore it before leaving this isolated test.
  const previous = process.env.PILOT_HOME;
  process.env.PILOT_HOME = pilotHome;
  try {
    const plugins = await loadLoopPlugins(config, root, [{ id: "same", version: "2.0.0", apiVersion: 2 }]);
    const created = await plugins[0].create({} as never);
    assert.equal((created as unknown as { selectedSource: string }).selectedSource, "project");
  } finally {
    if (previous === undefined) delete process.env.PILOT_HOME;
    else process.env.PILOT_HOME = previous;
  }
});
