import assert from "node:assert/strict";
import test from "node:test";
import fs, { mkdtemp, rm, writeFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { ImAttachmentDelivery } from "../../src/adapters/channel/protocol/ImAttachmentDelivery.js";

for (const mode of ["oversize", "growing", "exact"] as const) {
  test(`IM path attachment ${mode} reads bounded bytes from one handle and closes before delivery`, async t => {
    const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "attachment-bound-"));
    const path = join(root, "value.txt");
    await writeFile(path, mode === "exact" ? "abc" : "abcdef");
    const originalOpen = fs.open;
    const originalReadFile = fs.readFile;
    const handles = new Set<{ fd: number }>();
    let reads = 0, readFiles = 0, bytes = 0, prepared = 0, fallback = 0;
    t.mock.method(fs, "readFile", async function (...args: any[]) {
      readFiles++;
      return originalReadFile.apply(fs, args as never);
    });
    t.mock.method(fs, "open", async function (...args: any[]) {
      const handle = await originalOpen.apply(fs, args as never);
      handles.add(handle);
      const originalRead = handle.read;
      const originalStat = handle.stat;
      t.mock.method(handle, "read", async function (...readArgs: any[]) {
        reads++;
        const result = await originalRead.apply(handle, readArgs as never);
        bytes += result.bytesRead;
        return result;
      });
      t.mock.method(handle, "stat", async function (...statArgs: any[]) {
        const stat = await originalStat.apply(handle, statArgs as never);
        if (mode === "growing") stat.size = 0;
        return stat;
      });
      return handle;
    });
    syncBuiltinESMExports();
    const assertClosed = () => {
      assert.equal(handles.size, 1);
      assert.ok([...handles].every(handle => handle.fd === -1));
    };
    try {
      const delivery = new ImAttachmentDelivery({ maxBytes: 3,
        async sendPrepared(value) {
          prepared++;
          assertClosed();
          assert.equal(value.buffer.toString(), "abc");
        },
        async sendTextFallback() { fallback++; assertClosed(); },
      });
      const sent = await delivery.send({ type: "file", path, name: "value.txt", source: "tool_result" });
      assert.equal(sent, mode === "exact");
      assert.equal(prepared, mode === "exact" ? 1 : 0);
      assert.equal(fallback, mode === "exact" ? 0 : 1);
      assert.equal(readFiles, 0, "must not perform an unbounded readFile before the byte check");
      assert.ok(bytes <= 4, "growth probe reads at most maxBytes + 1");
      assertClosed();
      if (mode === "oversize") assert.equal(reads, 0, "known oversize file is refused before content read");
    } finally { t.mock.restoreAll(); syncBuiltinESMExports(); await rm(root, { recursive: true, force: true }); }
  });
}
