import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";

import {
  commandEnabled,
  emptyMenuState,
  normalizeMenuState,
} from "../../apps/desktop/src/desktopCommands.ts";
import {
  createFilePicker,
  filePickerOptions,
  normalizeFilePickerRequest,
} from "../../apps/desktop/src/filePicker.ts";

const request = { inputId: "picker-1", accept: "image/png,image/jpeg", multiple: false, directory: false };
const defaults = { images: "/Images", files: "/Downloads", directory: "/Home" };
const owner = { isDestroyed: () => false, webContents: new EventEmitter() };

test("W8 desktop type owners validate picker and command boundaries at runtime", async () => {
  assert.throws(() => normalizeFilePickerRequest({ ...request, inputId: "bad input" }), /Invalid file picker request/);
  assert.throws(() => normalizeFilePickerRequest({ ...request, multiple: "false" }), /Invalid file picker request/);
  assert.deepEqual(filePickerOptions(request, defaults.images, false).filters[0].extensions, ["png", "jpg", "jpeg"]);
  assert.deepEqual(filePickerOptions({ ...request, directory: true }, defaults.directory, false).properties, ["openDirectory"]);

  const calls = [];
  const assigned = [];
  const pick = createFilePicker({
    defaults,
    chinese: () => false,
    showDialog: async (_owner, options) => {
      calls.push(options);
      return { canceled: false, filePaths: ["/Photos/one.png"] };
    },
    assign: async (_owner, inputId, files) => assigned.push({ inputId, files }),
  });
  assert.equal(await pick(owner, request), "selected");
  assert.deepEqual(assigned, [{ inputId: "picker-1", files: ["/Photos/one.png"] }]);
  assert.equal(calls[0].defaultPath, defaults.images);
  assert.equal((await pick(owner, request)), "selected");
  assert.equal(calls[1].defaultPath, "/Photos");

  const ready = normalizeMenuState({ ready: true, hasProject: true, ignored: true });
  assert.equal(commandEnabled("files", ready), true);
  assert.equal(commandEnabled("find", ready), false);
  assert.equal(commandEnabled("unknown", ready), false);
  assert.equal(commandEnabled("files", { ...ready, blocked: true }), false);
  assert.deepEqual(normalizeMenuState(null), emptyMenuState);
});
