import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";

import { assignSelectedFiles, createFilePicker } from "../../apps/desktop/src/filePicker.ts";

const request = { inputId: "w8-input", accept: ".png", multiple: false, directory: false };
const defaults = { images: "/Images", files: "/Downloads", directory: "/Home" };

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

function ownerFixture() {
  const contents = new EventEmitter();
  return { owner: { webContents: contents, isDestroyed: () => false }, contents };
}

test("W8 desktop projection preserves source identity and invalidates retired DOM work", async () => {
  const { owner, contents } = ownerFixture();
  const release = deferred();
  const assigned = [];
  const paths = [];
  const pick = createFilePicker({
    defaults,
    chinese: () => false,
    showDialog: async (_owner, options) => {
      paths.push(options.defaultPath);
      return paths.length === 1 ? release.promise : { canceled: false, filePaths: ["/fresh/current.png"] };
    },
    assign: async (_owner, inputId, files) => assigned.push({ inputId, files }),
  });
  const pending = pick(owner, request);
  assert.equal(await pick(owner, request), "busy");
  contents.emit("did-start-navigation", {}, "https://replacement.invalid", false, true);
  release.resolve({ canceled: false, filePaths: ["/retired/selected.png"] });
  assert.equal(await pending, "canceled");
  assert.deepEqual(assigned, []);
  assert.equal(await pick(owner, request), "selected");
  assert.deepEqual(paths, [defaults.images, defaults.images]);
  assert.deepEqual(assigned, [{ inputId: request.inputId, files: ["/fresh/current.png"] }]);
  assert.deepEqual(contents.eventNames(), []);

  const entered = deferred();
  const commandRelease = deferred();
  const calls = [];
  let attached = false;
  let detaches = 0;
  Object.assign(contents, {
    debugger: {
      isAttached: () => attached,
      attach() { attached = true; },
      detach() { detaches += 1; attached = false; },
      async sendCommand(method) {
        calls.push(method);
        if (method === "DOM.performSearch") {
          entered.resolve();
          await commandRelease.promise;
          return { searchId: "w8-search", resultCount: 1 };
        }
        return method === "DOM.getSearchResults" ? { nodeIds: [7] } : {};
      },
    },
  });
  const assignment = assignSelectedFiles(owner, request.inputId, ["/retired/selected.png"]).catch((error) => error);
  await entered.promise;
  contents.emit("render-process-gone");
  commandRelease.resolve();
  assert.ok(await assignment instanceof Error);
  assert.equal(calls.includes("DOM.setFileInputFiles"), false);
  assert.equal(detaches, 1);
  assert.equal(attached, false);
  assert.deepEqual(contents.eventNames(), []);
});
