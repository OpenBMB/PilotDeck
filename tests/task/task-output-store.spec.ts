import test from "node:test";
import assert from "node:assert/strict";
import { TaskOutputStore } from "../../src/task/storage/TaskOutputStore.js";

test("task pagination retains incomplete UTF-8 bytes for the next read", () => {
  const store = new TaskOutputStore({ taskId: "synthetic" });
  store.append("\u4f1a\u8bae\u7eaa\u8981");
  const first = store.readSlice(0, 10);
  assert.equal(first.content, "\u4f1a\u8bae\u7eaa");
  assert.equal(first.nextOffset, 9);
  const second = store.readSlice(first.nextOffset, 10);
  assert.equal(first.content + second.content, "\u4f1a\u8bae\u7eaa\u8981");
  assert.equal(second.nextOffset, 12);
});

test("running tasks retain an incomplete tail until more bytes arrive", () => {
  const store = new TaskOutputStore({ taskId: "synthetic" });
  const bytes = Buffer.from("\u4f1a\u8bae");
  store.append(bytes.subarray(0, 4));
  const first = store.readSlice(0, undefined, false);
  assert.equal(first.content, "\u4f1a");
  assert.equal(first.nextOffset, 3);
  store.append(bytes.subarray(4));
  assert.equal(store.readSlice(first.nextOffset, undefined, false).content, "\u8bae");
});

test("task reads skip an initial continuation and replace a damaged final tail", () => {
  const store = new TaskOutputStore({ taskId: "synthetic" });
  store.append(Buffer.from([0xb8, 0xad, 0x41, 0xe4]));
  assert.equal(store.readSlice(0).content, "A\uFFFD");
  assert.equal(store.readSlice(0).nextOffset, 4);
});
