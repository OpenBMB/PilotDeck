import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";

import {
  assignSelectedFiles,
  createFilePicker,
  filePickerOptions,
  normalizeFilePickerRequest,
} from "../../apps/desktop/src/filePicker.ts";

const defaults = { images: "/Images", files: "/Downloads", directory: "/Home" };
const request = { inputId: "w8-picker", accept: "image/png,image/jpeg", multiple: false, directory: false };

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

test("W8 desktop controlled picker owns validation, projection and cleanup boundaries", async () => {
  const contents = new EventEmitter();
  const owner = { webContents: contents, isDestroyed: () => false };
  assert.throws(() => normalizeFilePickerRequest({ ...request, inputId: "bad input" }), /Invalid file picker request/);
  assert.deepEqual(filePickerOptions(request, defaults.images, false).filters[0].extensions, ["png", "jpg", "jpeg"]);
  assert.deepEqual(filePickerOptions({ ...request, directory: true }, defaults.directory, false).properties, ["openDirectory"]);

  const firstDialog = deferred();
  const dialogCalls = [];
  const assignments = [];
  const picker = createFilePicker({
    defaults,
    chinese: () => false,
    showDialog: async (_owner, options) => {
      dialogCalls.push(options);
      return dialogCalls.length === 1 ? firstDialog.promise : { canceled: false, filePaths: ["/Photos/current.png"] };
    },
    assign: async (_owner, inputId, files) => assignments.push({ inputId, files }),
  });
  const pending = picker(owner, request);
  assert.equal(await picker(owner, request), "busy");
  contents.emit("did-start-navigation", {}, "https://replacement.invalid", false, true);
  firstDialog.resolve({ canceled: false, filePaths: ["/retired/selected.png"] });
  assert.equal(await pending, "canceled");
  assert.deepEqual(assignments, []);
  assert.equal(await picker(owner, request), "selected");
  assert.equal(dialogCalls[1].defaultPath, defaults.images);
  assert.deepEqual(assignments, [{ inputId: request.inputId, files: ["/Photos/current.png"] }]);
  assert.equal(await picker(owner, request), "selected");
  assert.equal(dialogCalls[2].defaultPath, "/Photos");
  assert.deepEqual(contents.eventNames(), []);

  const entered = deferred();
  const release = deferred();
  let attached = false;
  let detaches = 0;
  Object.assign(contents, {
    debugger: {
      isAttached: () => attached,
      attach() { attached = true; },
      detach() { attached = false; detaches += 1; },
      async sendCommand(method) {
        if (method === "DOM.performSearch") {
          entered.resolve();
          await release.promise;
          return { searchId: "w8-search", resultCount: 1 };
        }
        if (method === "DOM.getSearchResults") return { nodeIds: [7] };
        return {};
      },
    },
  });
  const assignment = assignSelectedFiles(owner, request.inputId, ["/retired/selected.png"]).catch((error) => error);
  await entered.promise;
  contents.emit("render-process-gone");
  release.resolve();
  assert.ok(await assignment instanceof Error);
  assert.equal(detaches, 1);
  assert.equal(attached, false);
  assert.deepEqual(contents.eventNames(), []);
});
