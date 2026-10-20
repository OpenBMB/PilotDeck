import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";

const source = await readFile(new URL("../../products/pilotdeck-staffdeck-sop/scripts/export-composition.mjs", import.meta.url), "utf8");
const start = source.indexOf("function logExportCatch(");
const end = source.indexOf("\nconst options =", start);
assert.ok(start >= 0 && end > start);
const helper = source.slice(start, end);

function load(write) {
  return runInNewContext(`${helper}\nlogExportCatch`, {
    process: { stderr: { write }, stdout: { write() { assert.fail("Unexpected stdout diagnostic"); } } },
  });
}

test("export catch names are bounded and diagnostic output stays on stderr", () => {
  const output = [];
  const log = load(text => { output.push(text); });
  for (const name of ["AbortError", "A".repeat(80), "A".repeat(81), "payload\nprivate", "", "业务内容", 42]) {
    log("profile.provider-url", { name, code: "ENOENT", message: "private payload" }, "debug");
    const text = output.at(-1);
    assert.ok(text.startsWith("[pilotdeck-export:debug] profile.provider-url "));
    const details = JSON.parse(text.slice(text.indexOf("{")));
    assert.equal(details.error.name, typeof name === "string" && /^[A-Za-z0-9_.:-]{1,80}$/.test(name) ? name : "object");
    assert.equal(details.error.code, "ENOENT");
    assert.ok(!text.includes("private"));
  }
  assert.equal(output.length, 7);
});

test("export catch retains the original thrown object and protects hostile getters", () => {
  const output = [];
  const log = load(text => { output.push(text); });
  const original = Object.defineProperty(new Error("private"), "name", { get() { throw new Error("getter"); } });
  assert.throws(() => {
    try { throw original; }
    catch (error) { log("export", error); throw error; }
  }, error => error === original);
  assert.deepEqual(output, ["[pilotdeck-export] catch diagnostic unavailable\n"]);
});

test("export diagnostic failure tries one fixed fallback without replacing the original error", () => {
  let attempts = 0;
  const log = load(() => { attempts++; throw new Error("closed stderr"); });
  const original = new Error("export failed");
  assert.throws(() => {
    try { throw original; }
    catch (error) { log("export", error); throw error; }
  }, error => error === original);
  assert.equal(attempts, 2);
});
