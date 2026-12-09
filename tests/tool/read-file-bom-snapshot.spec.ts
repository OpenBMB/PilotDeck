import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { createEditFileTool } from "../../src/tool/builtin/editFile.js";
import { createReadFileTool } from "../../src/tool/builtin/readFile.js";
import { createWriteFileTool } from "../../src/tool/builtin/writeFile.js";

// Visual Studio, Windows PowerShell 5 and Excel CSV export write UTF-8 files with a BOM.
const BOM = "\uFEFF";
const ORIGINAL = `${BOM}using System;\nclass A {}\n`;

function context(cwd: string) {
  return {
    sessionId: "s1",
    turnId: "t1",
    cwd,
    permissionMode: "bypassPermissions" as const,
    permissionContext: {
      mode: "bypassPermissions" as const,
      cwd,
      additionalWorkingDirectories: [],
      canPrompt: true,
      bypassAvailable: true,
      rules: { allow: [], deny: [], ask: [] },
    },
    now: () => new Date("2026-07-09T00:00:00.000Z"),
  };
}

async function withBomFile(run: (projectRoot: string, filePath: string) => Promise<void>): Promise<void> {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-bom-"));
  try {
    const filePath = join(projectRoot, "Program.cs");
    await writeFile(filePath, ORIGINAL);
    await run(projectRoot, filePath);
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
}

test("edit_file edits a UTF-8 BOM file after a full read and keeps the BOM", async () => {
  await withBomFile(async (projectRoot, filePath) => {
    const runtimeContext = context(projectRoot);
    const read = await createReadFileTool().execute({ file_path: "Program.cs" }, runtimeContext);
    const shown = read.content[0];
    assert.ok(shown?.type === "text" && shown.text.startsWith("1|using System;"), "read_file should not show the BOM to the model");

    await createEditFileTool().execute({
      file_path: "Program.cs",
      old_string: "class A",
      new_string: "class B",
    }, runtimeContext);

    assert.equal(await readFile(filePath, "utf8"), `${BOM}using System;\nclass B {}\n`);
  });
});

test("write_file overwrites a UTF-8 BOM file after a full read", async () => {
  await withBomFile(async (projectRoot, filePath) => {
    const runtimeContext = context(projectRoot);
    await createReadFileTool().execute({ file_path: "Program.cs" }, runtimeContext);

    await createWriteFileTool().execute({ file_path: "Program.cs", content: "class C {}\n" }, runtimeContext);

    assert.equal(await readFile(filePath, "utf8"), "class C {}\n");
  });
});

test("edit_file edits the first line of a touched BOM file whose content did not change", async () => {
  await withBomFile(async (projectRoot, filePath) => {
    const runtimeContext = context(projectRoot);
    await createReadFileTool().execute({ file_path: "Program.cs" }, runtimeContext);
    const later = new Date(Date.now() + 60_000);
    await utimes(filePath, later, later);

    await createEditFileTool().execute({
      file_path: "Program.cs",
      old_string: "using System;",
      new_string: "using System.IO;",
    }, runtimeContext);

    assert.equal(await readFile(filePath, "utf8"), `${BOM}using System.IO;\nclass A {}\n`);
  });
});

test("edit_file still rejects a BOM file changed on disk after the read", async () => {
  await withBomFile(async (projectRoot, filePath) => {
    const runtimeContext = context(projectRoot);
    await createReadFileTool().execute({ file_path: "Program.cs" }, runtimeContext);
    const external = `${BOM}using System;\nclass A { int x; }\n`;
    await writeFile(filePath, external);
    const later = new Date(Date.now() + 60_000);
    await utimes(filePath, later, later);

    await assert.rejects(
      createEditFileTool().execute({
        file_path: "Program.cs",
        old_string: "class A",
        new_string: "class B",
      }, runtimeContext),
      /File has changed since the last read/,
    );
    assert.equal(await readFile(filePath, "utf8"), external);
  });
});
