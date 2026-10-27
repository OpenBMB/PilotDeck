import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import { normalizeMenuState, commandEnabled } from "../../apps/desktop/src/desktopCommands.ts";
import { normalizeFilePickerRequest, filePickerOptions, createFilePicker } from "../../apps/desktop/src/filePicker.ts";

const request = { inputId: "compat-input", accept: "application/x-unknown", multiple: false, directory: false };
const defaults = { images: "/Images", files: "/Downloads", directory: "/Home" };
const owner = () => ({ isDestroyed: () => false, webContents: new EventEmitter() });

test("W8 desktop compatibility keeps known fields and explicit unknown MIME fallback", () => {
  const extended = { ...request, futureField: { enabled: true } };
  const normalized = normalizeFilePickerRequest(extended);
  assert.deepEqual(normalized, request);
  assert.notEqual(normalized, extended);
  assert.deepEqual(extended.futureField, { enabled: true });
  const mapped = filePickerOptions(normalized, defaults.files, false);
  assert.deepEqual(mapped.properties, ["openFile"]);
  assert.equal(Object.hasOwn(mapped, "filters"), false);
  const oldMenu = { ready: true, hasProject: true, futureFlag: true };
  const state = normalizeMenuState(oldMenu);
  assert.deepEqual(state, { ready: true, blocked: false, canNewConversation: false,
    hasProject: true, canFind: false, sidebarVisible: false });
  assert.equal(commandEnabled("files", state), true);
  assert.equal(commandEnabled("future-command", state), false);
  assert.equal(normalizeMenuState({ ready: "true" }).ready, false);
});

test("W8 dialog rejection preserves original error and releases picker for next request", async () => {
  const window = owner();
  const failure = Object.assign(new Error("dialog unavailable"), { code: "E_DIALOG" });
  let calls = 0;
  let assigned = 0;
  const pick = createFilePicker({ defaults, chinese: () => false,
    showDialog: async () => { if (++calls === 1) throw failure; return { canceled: true, filePaths: [] }; },
    assign: async () => { assigned += 1; } });
  await assert.rejects(pick(window, request), error => error === failure && error.code === "E_DIALOG");
  assert.deepEqual(window.webContents.eventNames(), []);
  assert.equal(await pick(window, request), "canceled");
  assert.equal(calls, 2);
  assert.equal(assigned, 0);
  assert.deepEqual(window.webContents.eventNames(), []);
});

test("W8 assignment rejection preserves error and previous directory until a later success", async () => {
  const window = owner();
  const failure = new TypeError("assignment unavailable");
  const paths = [];
  let assignments = 0;
  const pick = createFilePicker({ defaults, chinese: () => false,
    showDialog: async (_owner, options) => {
      paths.push(options.defaultPath);
      return paths.length === 3 ? { canceled: false, filePaths: [] }
        : { canceled: false, filePaths: ["/candidate/file.bin"] };
    },
    assign: async () => { if (++assignments === 1) throw failure; } });
  await assert.rejects(pick(window, request), error => error === failure);
  assert.deepEqual(window.webContents.eventNames(), []);
  assert.equal(await pick(window, request), "selected");
  assert.equal(await pick(window, request), "canceled");
  assert.deepEqual(paths, [defaults.files, defaults.files, "/candidate"]);
  assert.equal(assignments, 2);
  assert.deepEqual(window.webContents.eventNames(), []);
});
