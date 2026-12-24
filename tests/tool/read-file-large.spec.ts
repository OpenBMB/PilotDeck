import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile, utimes } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import fsPromises from "node:fs/promises";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";

import { getTokenizer } from "../../src/context/budget/tokenizer.js";
import { createEditFileTool } from "../../src/tool/builtin/editFile.js";
import { createReadFileTool } from "../../src/tool/builtin/readFile.js";
import { hasBinaryExtension } from "../../src/tool/builtin/filesystem/fileTypeSafety.js";
import { readFileInRange } from "../../src/tool/builtin/filesystem/readFileInRange.js";

function context(cwd: string) {
  return {
    sessionId: "s1",
    turnId: "t1",
    writeSnapshotPolicy: "strict" as const,
    cwd,
    permissionMode: "bypassPermissions" as const,
    permissionContext: {
      mode: "bypassPermissions" as const,
      cwd,
      additionalWorkingDirectories: [] as string[],
      canPrompt: true,
      bypassAvailable: true,
      rules: { allow: [], deny: [], ask: [] },
    },
    now: () => new Date("2026-07-09T00:00:00.000Z"),
  };
}

function textOf(result: Awaited<ReturnType<ReturnType<typeof createReadFileTool>["execute"]>>): string {
  return result.content[0]?.type === "text" ? result.content[0].text : "";
}

test("read_file auto-pages large text files instead of failing", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-read-large-"));
  try {
    const lines = Array.from({ length: 5000 }, (_, index) => `line-${index + 1} ${"x".repeat(80)}`);
    await writeFile(join(projectRoot, "large.txt"), lines.join("\n"));

    const result = await createReadFileTool().execute({ file_path: "large.txt" }, context(projectRoot));
    const text = textOf(result);

    assert.match(text, /^1\|line-1/m);
    assert.match(text, /Continue with read_file\({ file_path: "large\.txt", offset: \d+, limit: \d+ }\)/);
    assert.equal((result.data as { autoPaged?: boolean }).autoPaged, true);
    assert.ok((result.data as { nextOffset?: number }).nextOffset! > 1);
    assert.equal(result.metadata?.truncated, true);
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
});

test("read_file rejects Office container files during validation", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-read-office-"));
  try {
    await writeFile(join(projectRoot, "sample.docx"), Buffer.from("PK".padEnd(128, "x")));

    const tool = createReadFileTool();
    const result = await tool.validateInput?.({ file_path: "sample.docx" }, context(projectRoot));

    assert.equal(result?.ok, false);
    if (result?.ok === false) {
      assert.equal(result.issues[0]?.path, "file_path");
      assert.match(result.issues[0]?.message ?? "", /binary files are not supported/);
    }
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
});

test("read_file explicit limit reads a large file range without auto paging", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-read-range-"));
  try {
    const lines = Array.from({ length: 5000 }, (_, index) => `line-${index + 1} ${"x".repeat(80)}`);
    await writeFile(join(projectRoot, "large.txt"), lines.join("\n"));

    const result = await createReadFileTool().execute({ file_path: "large.txt", offset: 3000, limit: 3 }, context(projectRoot));
    const text = textOf(result);

    assert.match(text, /^3000\|line-3000/m);
    assert.match(text, /^3002\|line-3002/m);
    assert.doesNotMatch(text, /^3003\|line-3003/m);
    assert.equal((result.data as { autoPaged?: boolean }).autoPaged, false);
    assert.equal((result.data as { nextOffset?: number }).nextOffset, 3003);
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
});

test("read_file auto-shrinks oversized persisted tool-result ref ranges", async t => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-read-ref-autopage-"));
  try {
    const refPath = join(projectRoot, ".pilotdeck", "tool-results", "refs", "result-0001.txt");
    await mkdir(join(projectRoot, ".pilotdeck", "tool-results", "refs"), { recursive: true });
    await writeFile(refPath, Array.from({ length: 300 }, (_, index) => `line-${index + 1} ${"x".repeat(1200)}`).join("\n"));

    const encode = t.mock.method(getTokenizer(), "encode");
    const result = await createReadFileTool().execute({
      file_path: ".pilotdeck/tool-results/refs/result-0001.txt",
      offset: 1,
      limit: 200,
    }, context(projectRoot));
    const text = textOf(result);

    const encodedPages = encode.mock.calls.map(call => call.arguments[0]);
    assert.equal(new Set(encodedPages).size, encodedPages.length, "each candidate page is tokenized at most once");
    assert.match(text, /^1\|line-1/m);
    assert.match(text, /persisted tool result was too large for the requested range/);
    assert.match(text, /Continue with read_file\({ file_path: "\.pilotdeck\/tool-results\/refs\/result-0001\.txt", offset: \d+, limit: \d+ }\)/);
    assert.equal((result.data as { autoPaged?: boolean }).autoPaged, true);
    assert.ok((result.data as { endLine?: number }).endLine! < 200);
    assert.ok((result.data as { nextOffset?: number }).nextOffset! > 1);
    assert.equal(result.metadata?.truncated, true);
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
});

test("read_file keeps explicit oversized ordinary file ranges strict", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-read-ordinary-strict-"));
  try {
    await writeFile(join(projectRoot, "large.txt"), Array.from({ length: 300 }, (_, index) => `line-${index + 1} ${"x".repeat(1200)}`).join("\n"));

    await assert.rejects(
      () => createReadFileTool().execute({ file_path: "large.txt", offset: 1, limit: 200 }, context(projectRoot)),
      /exceeds the text token budget/,
    );
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
});

test("read_file explicit limit records a ranged snapshot for follow-up edits", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-read-range-edit-"));
  try {
    await writeFile(join(projectRoot, "target.txt"), "alpha\nbeta\ngamma\n");
    const runtimeContext = context(projectRoot);

    await createReadFileTool().execute({ file_path: "target.txt", offset: 2, limit: 1 }, runtimeContext);
    const edited = await createEditFileTool().execute({
      file_path: "target.txt",
      old_string: "beta",
      new_string: "BETA",
    }, runtimeContext);

    const text = edited.content[0]?.type === "text" ? edited.content[0].text : "";
    assert.match(text, /Updated target\.txt/);
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
});

test("read_file auto-paged large files record a ranged snapshot for follow-up edits", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-read-autopage-edit-"));
  try {
    const lines = Array.from({ length: 5000 }, (_, index) => `line-${index + 1} ${"x".repeat(80)}`);
    await writeFile(join(projectRoot, "large.txt"), lines.join("\n"));
    const runtimeContext = context(projectRoot);

    await createReadFileTool().execute({ file_path: "large.txt" }, runtimeContext);
    const edited = await createEditFileTool().execute({
      file_path: "large.txt",
      old_string: "line-1 ",
      new_string: "LINE-1 ",
    }, runtimeContext);

    const text = edited.content[0]?.type === "text" ? edited.content[0].text : "";
    assert.match(text, /Updated large\.txt/);
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
});

test("read_file character-pages oversized lines regardless of file extension", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-read-long-line-"));
  try {
    const content = `prefix-${"x".repeat(125_000)}-middle-${"y".repeat(125_000)}-suffix`;
    for (const filePath of ["one-line.txt", "minified.js", "data.json", "session.jsonl", "extensionless"]) {
      await writeFile(join(projectRoot, filePath), content);
      const reader = createReadFileTool();
      const runtimeContext = context(projectRoot);
      for (const input of [{ file_path: filePath }, { file_path: filePath, offset: 1, limit: 1 }]) {
        const initial = await reader.execute(input, runtimeContext);
        assert.match(textOf(initial), /^1\|prefix-/);
        assert.match(textOf(initial), /char_offset/);
        assert.equal((initial.data as { autoPaged?: boolean }).autoPaged, true);
      }
      let reconstructed = "";
      let charOffset = 0;
      while (true) {
        const page = await reader.execute(
          { file_path: filePath, offset: 1, char_offset: charOffset },
          runtimeContext,
        );
        reconstructed += textOf(page).split("\n")[0].replace(/^1\|/, "");
        const next = (page.data as { nextCharOffset?: number }).nextCharOffset;
        if (next === undefined) break;
        assert.ok(next > charOffset);
        charOffset = next;
      }
      assert.equal(reconstructed, content, filePath);
    }
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
});

test("read_file classifies common Office formats as binary", () => {
  for (const extension of ["xlsx", "xls", "docx", "doc", "pptx", "ppt", "ods", "odt", "odp"]) {
    assert.equal(hasBinaryExtension(`sample.${extension}`), true, `expected .${extension} to be binary`);
  }
});

test("character pages retain external continuation paths and editable version snapshots", async () => {
  const root = await mkdtemp(join(tmpdir(), "read-character-edit-"));
  try {
    const external = join(root, "extra");
    await mkdir(external);
    const target = join(external, "build.log");
    await writeFile(target, `visible-field ${"x".repeat(250_000)}`);
    const ctx = context(root);
    ctx.permissionContext.additionalWorkingDirectories.push(external);
    const reader = createReadFileTool();
    const first = await reader.execute({ file_path: target }, ctx);
    assert.ok(textOf(first).includes(JSON.stringify(target)));
    for (let charOffset = 4000; charOffset < 250_014; charOffset += 4000) {
      await reader.execute({ file_path: target, char_offset: charOffset }, ctx);
    }
    await createEditFileTool().execute({
      file_path: target, old_string: "visible-field", new_string: "edited-field",
    }, ctx);
    await reader.execute({ file_path: target, char_offset: 0 }, ctx);
    await writeFile(target, "changed after reading");
    await utimes(target, new Date(), new Date(Date.now() + 2000));
    await assert.rejects(createEditFileTool().execute({
      file_path: target, old_string: "changed", new_string: "unsafe",
    }, ctx), /changed since the last read/);
    const refreshed = await reader.execute({ file_path: target, char_offset: 0 }, ctx);
    assert.match(textOf(refreshed), /changed after reading/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("63 character pages reuse one file-version index instead of rescanning a 4MB log", async t => {
  const root = await mkdtemp(join(tmpdir(), "read-index-reuse-"));
  try {
    const target = join(root, "build.log");
    await writeFile(target, "x".repeat(250_000) + "\n" + "log output\n".repeat(400_000));
    const originalRead = fsPromises.readFile;
    const originalStream = fs.createReadStream;
    let reads = 0;
    let scans = 0;
    const spy = t.mock.method(fsPromises, "readFile", (...args: Parameters<typeof originalRead>) => {
      if (args[0] === target) reads++;
      return originalRead(...args);
    });
    const streamSpy = t.mock.method(fs, "createReadStream", (...args: Parameters<typeof originalStream>) => {
      if (args[0] === target) scans++;
      return originalStream(...args);
    });
    syncBuiltinESMExports();
    t.after(() => { spy.mock.restore(); streamSpy.mock.restore(); syncBuiltinESMExports(); });
    for (let page = 0; page < 63; page++) {
      const range = await readFileInRange(target, 1, 1);
      assert.equal(range.content.length, 250_000);
      assert.equal(range.totalLines, 400_001);
    }
    assert.equal(reads, 0);
    assert.equal(scans, 1);
    spy.mock.restore();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("read_file rejects ranged binary input instead of hanging", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-read-binary-range-"));
  try {
    const filePath = join(projectRoot, "unknown.payload");
    await writeFile(filePath, Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x61, 0x62, 0x63]));

    await assert.rejects(
      () => readFileInRange(filePath, 1, 20),
      /appears to be a binary file/,
    );
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
});

test("read_file range honors an aborted signal", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-read-aborted-range-"));
  try {
    const filePath = join(projectRoot, "large.txt");
    await writeFile(filePath, Array.from({ length: 100 }, (_, index) => `line-${index + 1}`).join("\n"));
    const controller = new AbortController();
    controller.abort();

    await assert.rejects(
      () => readFileInRange(filePath, 1, 20, controller.signal),
      (error: unknown) => error instanceof Error
        && error.name === "PilotDeckToolRuntimeError"
        && (error as { code?: string }).code === "tool_aborted",
    );
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
});
