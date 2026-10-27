import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createNodeStdioLspProvider } from "../../src/lsp/provider/NodeStdioLspProvider.js";

test("W3 installed clangd resolves original definition and hover then seals disposed provider", async () => {
  const command = process.env.W3_CLANGD ?? "/usr/bin/clangd";
  const version = spawnSync(command, ["--version"], { encoding: "utf8", timeout: 5000 });
  assert.equal(version.status, 0);
  assert.match(version.stdout, /clangd version/);
  const root = await mkdtemp(join(tmpdir(), "W3-real-lsp-"));
  const filePath = join(root, "sample.cpp");
  await writeFile(filePath, "int answer() { return 42; }\nint main() { return answer(); }\n");
  const provider = createNodeStdioLspProvider({ id: "installed-clangd", command,
    args: ["--background-index=false", "--clang-tidy=false", "--log=error"], extensionToLanguage: { ".cpp": "cpp" },
    requestTimeoutMs: 15000, shutdownTimeoutMs: 2000 });
  const request = { operation: "goToDefinition" as const, filePath, workspaceRoot: root, languageId: "cpp", position: { line: 1, character: 22 } };
  try {
    const definition = await provider.query(request);
    assert.equal(definition.kind, "locations");
    if (definition.kind === "locations") {
      assert.equal(definition.locations.length, 1);
      assert.equal(definition.locations[0]?.range.start.line, 0);
      assert.equal(definition.locations[0]?.uri, new URL(`file://${filePath}`).href);
    }
    const hover = await provider.query({ ...request, operation: "hover" });
    assert.equal(hover.kind, "hover");
    if (hover.kind === "hover") assert.match(hover.hover?.contents ?? "", /answer/);
    await provider.dispose?.();
    await assert.rejects(provider.query(request), /disposed|closed/);
    console.info(JSON.stringify({ server: version.stdout.split("\n")[0], queries: 2, definitionLine: 0, disposedRefusesQuery: true }));
  } finally { await provider.dispose?.(); await rm(root, { recursive: true, force: true }); }
});
