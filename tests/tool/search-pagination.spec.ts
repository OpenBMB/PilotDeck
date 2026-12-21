import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { createGlobTool } from "../../src/tool/builtin/glob.js";
import { createGrepTool } from "../../src/tool/builtin/grep.js";
import { createReadFileTool } from "../../src/tool/builtin/readFile.js";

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

test("glob result text tells the model when more files are available", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pilotdeck-glob-test-"));
  try {
    await writeFile(join(dir, "a.txt"), "a");
    await writeFile(join(dir, "b.txt"), "b");
    await writeFile(join(dir, "c.txt"), "c");

    const result = await createGlobTool().execute({ pattern: "*.txt", limit: 2 }, context(dir));
    const text = result.content[0]?.type === "text" ? result.content[0].text : "";

    assert.match(text, /\[glob pagination\] returned=2 total=3 truncated=true limit=2/);
    assert.match(text, /More files are available/);
    assert.deepEqual((result.data as any).truncated, true);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("grep result text includes next offset when paginated", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pilotdeck-grep-test-"));
  try {
    await writeFile(join(dir, "a.txt"), "needle one\nneedle two\nneedle three\n");

    const result = await createGrepTool().execute(
      { pattern: "needle", output_mode: "content", head_limit: 2 },
      context(dir),
    );
    const text = result.content[0]?.type === "text" ? result.content[0].text : "";

    assert.match(text, /\[grep pagination\] returned=2 total=3 offset=0 limit=2 truncated=true/);
    assert.match(text, /Call grep again with offset=2 and head_limit=2/);
    assert.deepEqual((result.data as any).truncated, true);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("grep and read_file can recover a registered transcript outside the workspace", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "pilotdeck-grep-workspace-"));
  const history = await mkdtemp(join(tmpdir(), "pilotdeck-grep-history-"));
  const transcriptPath = join(history, "session.jsonl");
  try {
    await writeFile(transcriptPath, '{"text":"original conversation needle"}\n');
    const input = { pattern: "needle", path: transcriptPath, output_mode: "content" as const };
    const baseContext = context(workspace);
    const restrictedContext = {
      ...baseContext,
      permissionMode: "default" as const,
      permissionContext: { ...baseContext.permissionContext, mode: "default" as const },
    };
    await assert.rejects(() => createGrepTool().execute(input, restrictedContext));
    const registeredContext = { ...restrictedContext, allowedReadFiles: [transcriptPath] };
    const found = await createGrepTool().execute(input, registeredContext);
    assert.match(JSON.stringify(found.content), /original conversation needle/);
    const read = await createReadFileTool().execute({ file_path: transcriptPath }, registeredContext);
    assert.match(JSON.stringify(read.content), /original conversation needle/);
  } finally {
    await rm(workspace, { recursive: true, force: true });
    await rm(history, { recursive: true, force: true });
  }
});

test("oversized transcript lines support character pagination without losing middle content", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "pilotdeck-transcript-workspace-"));
  const history = await mkdtemp(join(tmpdir(), "pilotdeck-transcript-history-"));
  const transcriptPath = join(history, "session.jsonl");
  try {
    const line = JSON.stringify({ text: "abc ".repeat(20_000) + "original-needle" + "abc ".repeat(20_000) });
    await writeFile(transcriptPath, line + "\n");
    const registeredContext = {
      ...context(workspace),
      permissionMode: "default" as const,
      permissionContext: { ...context(workspace).permissionContext, mode: "default" as const },
      allowedReadFiles: [transcriptPath],
    };
    const found = await createGrepTool().execute(
      { pattern: "original-needle", path: transcriptPath, output_mode: "content" },
      registeredContext,
    );
    assert.match(JSON.stringify(found.content), /session.jsonl:1:/);
    const reader = createReadFileTool();
    const initial = await reader.execute({ file_path: transcriptPath, offset: 1, limit: 1 }, registeredContext);
    assert.match(JSON.stringify(initial.content), /char_offset/);
    let reconstructed = "";
    let charOffset = 0;
    while (true) {
      const page = await reader.execute({ file_path: transcriptPath, offset: 1, char_offset: charOffset }, registeredContext);
      const block = page.content[0];
      assert.equal(block.type, "text");
      if (block.type !== "text") throw new Error("Expected text page");
      reconstructed += block.text.split("\n")[0].replace(/^1\|/, "");
      const next = (page.data as { nextCharOffset?: number }).nextCharOffset;
      if (next === undefined) break;
      assert.ok(next > charOffset);
      charOffset = next;
    }
    assert.equal(reconstructed, line);
    const defaultRead = await reader.execute({ file_path: transcriptPath }, registeredContext);
    assert.match(JSON.stringify(defaultRead.content), /char_offset/);
    await assert.rejects(() => reader.execute(
      { file_path: transcriptPath, char_offset: 0 },
      { ...registeredContext, allowedReadFiles: [] },
    ));
  } finally {
    await rm(workspace, { recursive: true, force: true });
    await rm(history, { recursive: true, force: true });
  }
});
