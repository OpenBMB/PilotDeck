import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { createEditFileTool } from "../../src/tool/builtin/editFile.js";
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

// Each contains a String.prototype.replace substitution pattern: $$, $', $`, $&.
const DOLLAR_STRINGS = [
  "\t@echo $$HOME",
  "$$E = mc^2$$",
  "IFS=$'\\n'",
  "prefix $` suffix",
  "return input.replace(/[.*+?^${}()|[\\]\\\\]/g, \"\\\\$&\");",
];

for (const replaceAll of [false, true]) {
  for (const newString of DOLLAR_STRINGS) {
    test(`edit_file writes ${JSON.stringify(newString)} literally (replace_all: ${replaceAll})`, async () => {
      const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-edit-literal-"));
      try {
        await writeFile(join(projectRoot, "target.txt"), "before\nPLACEHOLDER\nafter\n");
        const runtimeContext = context(projectRoot);

        await createReadFileTool().execute({ file_path: "target.txt" }, runtimeContext);
        await createEditFileTool().execute({
          file_path: "target.txt",
          old_string: "PLACEHOLDER",
          new_string: newString,
          ...(replaceAll ? { replace_all: true } : {}),
        }, runtimeContext);

        assert.equal(
          await readFile(join(projectRoot, "target.txt"), "utf8"),
          `before\n${newString}\nafter\n`,
        );
      } finally {
        await rm(projectRoot, { recursive: true, force: true });
      }
    });
  }
}

const LINE_ENDING_CASES = [
  {
    name: "LF input edits a CRLF file",
    before: "head\r\nold\r\nvalue\r\ntail\r\n",
    oldString: "old\nvalue",
    newString: "new\nvalue",
    expected: "head\r\nnew\r\nvalue\r\ntail\r\n",
  },
  {
    name: "CRLF input edits an LF file",
    before: "head\nold\nvalue\ntail\n",
    oldString: "old\r\nvalue",
    newString: "new\r\nvalue",
    expected: "head\nnew\nvalue\ntail\n",
  },
  {
    name: "single-line match inherits file line endings",
    before: "head\r\nold\r\ntail\r\n",
    oldString: "old",
    newString: "new\nvalue",
    expected: "head\r\nnew\r\nvalue\r\ntail\r\n",
  },
  {
    name: "replace_all preserves each region's line endings",
    before: "old\nvalue\nmiddle\r\nold\r\nvalue\r\ntail",
    oldString: "old\nvalue",
    newString: "new\r\nvalue",
    expected: "new\nvalue\nmiddle\r\nnew\r\nvalue\r\ntail",
    replaceAll: true,
  },
  {
    name: "smart quotes and CRLF matching preserve original offsets",
    before: "head\r\n\u201cold\u201d\r\nvalue\r\ntail",
    oldString: '"old"\nvalue',
    newString: '"new"\nvalue',
    expected: 'head\r\n"new"\r\nvalue\r\ntail',
  },
  {
    name: "mixed line endings within a match",
    before: "head\nold\r\nmiddle\nvalue\r\ntail",
    oldString: "old\nmiddle\nvalue",
    newString: "new\nmiddle\nvalue",
    expected: "head\nnew\r\nmiddle\r\nvalue\r\ntail",
  },
];

for (const fixture of LINE_ENDING_CASES) {
  test(`edit_file ${fixture.name}`, async () => {
    const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-edit-eol-"));
    try {
      const filePath = join(projectRoot, "target.txt");
      await writeFile(filePath, fixture.before);
      const runtimeContext = context(projectRoot);
      await createReadFileTool().execute({ file_path: "target.txt" }, runtimeContext);
      const result = await createEditFileTool().execute({
        file_path: "target.txt",
        old_string: fixture.oldString,
        new_string: fixture.newString,
        replace_all: fixture.replaceAll ?? false,
      }, runtimeContext);
      assert.equal(await readFile(filePath, "utf8"), fixture.expected);
      assert.equal(result.data?.replacements, fixture.replaceAll ? 2 : 1);
    } finally {
      await rm(projectRoot, { recursive: true, force: true });
    }
  });
}

test("edit_file rejects duplicate matches across LF and CRLF without changing the file", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-edit-eol-"));
  try {
    const filePath = join(projectRoot, "target.txt");
    const before = "old\nvalue\nold\r\nvalue\r\n";
    await writeFile(filePath, before);
    const runtimeContext = context(projectRoot);
    await createReadFileTool().execute({ file_path: "target.txt" }, runtimeContext);
    await assert.rejects(createEditFileTool().execute({
      file_path: "target.txt",
      old_string: "old\nvalue",
      new_string: "new\nvalue",
    }, runtimeContext), /Found 2 matches/);
    assert.equal(await readFile(filePath, "utf8"), before);
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
});

for (const ranged of [false, true]) {
  test(`read_file LF output edits CRLF source: 3 single-line and 9 multiline edits (${ranged ? "indexed range" : "full read"})`, async () => {
    const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-read-edit-eol-"));
    try {
      const filePath = join(projectRoot, "target.txt");
      const cases = Array.from({ length: 12 }, (_, index) => ({
        lines: index < 3
          ? [`single_${index} = old`]
          : [`block_${index} {`, "  value = old", "}"],
      }));
      const originalLines = ["// untouched header", ...cases.flatMap(({ lines }) => lines), "// untouched footer"];
      await writeFile(filePath, `${originalLines.join("\r\n")}\r\n`);
      const runtimeContext = context(projectRoot);
      const expectedLines = [...originalLines];
      let startLine = 2;
      for (const { lines } of cases) {
        const read = await createReadFileTool().execute({
          file_path: "target.txt",
          ...(ranged ? { offset: startLine, limit: lines.length } : {}),
        }, runtimeContext);
        const displayed = read.content
          .filter((item) => item.type === "text")
          .map((item) => item.text)
          .join("\n");
        assert.ok(!displayed.includes("\r"), "read_file must expose LF text to the model");
        const oldString = displayed.split("\n")
          .filter((line) => {
            const number = Number(line.slice(0, line.indexOf("|")));
            return number >= startLine && number < startLine + lines.length;
          })
          .map((line) => line.slice(line.indexOf("|") + 1))
          .join("\n");
        assert.equal(oldString, lines.join("\n"));
        const newString = oldString.replace("old", "new");
        const edit = await createEditFileTool().execute({
          file_path: "target.txt",
          old_string: oldString,
          new_string: newString,
        }, runtimeContext);
        assert.equal(edit.data?.replacements, 1);
        expectedLines.splice(startLine - 1, lines.length, ...newString.split("\n"));
        assert.deepEqual(
          await readFile(filePath),
          Buffer.from(`${expectedLines.join("\r\n")}\r\n`),
          "each edit must preserve CRLF and all untouched bytes",
        );
        startLine += lines.length;
      }
    } finally {
      await rm(projectRoot, { recursive: true, force: true });
    }
  });
}
