import assert from "node:assert/strict";
import test from "node:test";
import {
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  applyCommandChanges,
  workingFiles,
} from "../../src/agent/collaboration/commandChanges.js";

test("sandbox changes respect the total cap and roll back failed checkpoints, including file/directory changes", async (t) => {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), "pd-command-import-")),
  );
  t.after(() => rm(root, { recursive: true, force: true }));
  const bytes = Buffer.from("original");
  const generated = new Map(
    Array.from({ length: 127 }, (_, i): [string, Buffer] => ["f" + i, bytes]),
  );
  const job = {
    root,
    phase: "execute" as const,
    outputs: [],
    approved: new Map<string, Buffer>(),
    generated,
    baseline: new Map<string, string | null>(),
    controller: new AbortController(),
  };
  await Promise.all(
    [...generated.keys()].map((p) => writeFile(join(root, p), bytes)),
  );
  const original = workingFiles(job);
  const changes = new Map([
    ["f0/sub", Buffer.from("sub")],
    ["new", Buffer.from("new")],
  ]);
  let saves = 0;
  await assert.rejects(
    applyCommandChanges(
      job,
      original,
      new Map([...changes, ["overflow", bytes]]),
      ["f0"],
      async () => {
        saves++;
      },
    ),
    /limit/,
  );
  assert.equal(saves, 0);
  assert.equal((await readdir(root)).length, 127);
  await assert.rejects(
    applyCommandChanges(job, original, changes, ["f0"], async () => {
      throw new Error("checkpoint");
    }),
    /checkpoint/,
  );
  assert.deepEqual(workingFiles(job), original);
  assert.deepEqual(await readFile(join(root, "f0")), bytes);
  assert.equal((await readdir(root)).length, 127);
  await applyCommandChanges(job, original, changes, ["f0"], async () => {
    saves++;
  });
  assert.equal(job.generated.size, 128);
  assert.equal(saves, 1);
  assert.equal(await readFile(join(root, "f0/sub"), "utf8"), "sub");
});
