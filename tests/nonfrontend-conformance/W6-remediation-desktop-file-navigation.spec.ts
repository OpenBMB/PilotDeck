import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { createFilePicker, assignSelectedFiles } from '../../apps/desktop/src/filePicker.js';
import type { BrowserWindow } from 'electron';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

for (const scene of ['subframe', 'in-place', 'renderer-gone', 'destroyed'] as const) {
  test(`W6 Desktop held file dialog ${scene} retains original document admission policy`, async () => {
    const { owner, contents } = ownerFixture();
    const release = deferred<{ canceled: boolean; filePaths: string[] }>(); let assignments = 0;
    const pick = createFilePicker({ defaults, chinese: () => false, showDialog: () => release.promise,
      assign: async () => { assignments++; } });
    const pending = pick(owner, request);
    if (scene === 'subframe') contents.emit('did-start-navigation', {}, 'https://subframe.invalid', false, false);
    else if (scene === 'in-place') contents.emit('did-start-navigation', {}, 'https://original.invalid/#anchor', true, true);
    else contents.emit(scene === 'renderer-gone' ? 'render-process-gone' : 'destroyed');
    release.resolve({ canceled: false, filePaths: ['/original/selected.png'] });
    const valid = scene === 'subframe' || scene === 'in-place';
    assert.equal(await pending, valid ? 'selected' : 'canceled');
    assert.equal(assignments, valid ? 1 : 0);
    assert.deepEqual(contents.eventNames(), []);
  });
}

test('W6 Desktop retired assignment releases only its original search and retains borrowed debugger attachment', async () => {
  const { owner, contents } = ownerFixture();
  const entered = deferred<void>(); const release = deferred<void>();
  const calls: Array<{ method: string; params: unknown }> = []; let detaches = 0;
  Object.assign(contents, { debugger: {
    isAttached: () => true, attach() { assert.fail('borrowed debugger already attached'); }, detach() { detaches++; },
    async sendCommand(method: string, params: unknown) {
      calls.push({ method, params });
      if (method === 'DOM.performSearch') { entered.resolve(); await release.promise; return { searchId: 'original-search', resultCount: 1 }; }
      return {};
    },
  } });
  const pending = assignSelectedFiles(owner, request.inputId, ['/original/selected.png']).catch(error => error);
  await entered.promise; contents.emit('render-process-gone'); release.resolve();
  assert.ok(await pending instanceof Error);
  assert.deepEqual(calls.map(call => call.method), ['DOM.getDocument', 'DOM.performSearch', 'DOM.discardSearchResults']);
  assert.deepEqual(calls[2].params, { searchId: 'original-search' });
  assert.equal(detaches, 0); assert.deepEqual(contents.eventNames(), []);
});
const request = { inputId: 'original-input', accept: '.png', multiple: false, directory: false };
const defaults = { images: '/original-images', files: '/original-files', directory: '/original-home' };
function ownerFixture() {
  const contents = new EventEmitter();
  const owner = { webContents: contents, isDestroyed: () => false } as unknown as BrowserWindow;
  return { owner, contents };
}

test('W6 Desktop held file dialog main-frame navigation retires selection without changing remembered directory', async () => {
  const { owner, contents } = ownerFixture();
  const release = deferred<{ canceled: boolean; filePaths: string[] }>();
  const assigned: unknown[] = []; const paths: unknown[] = []; let dialogs = 0;
  const pick = createFilePicker({ defaults, chinese: () => false,
    showDialog: async (_owner, options) => {
      paths.push(options.defaultPath);
      if (++dialogs === 1) return release.promise;
      return { canceled: false, filePaths: ['/fresh/current.png'] };
    },
    assign: async (_owner, input, files) => { assigned.push({ input, files }); },
  });
  const first = pick(owner, request);
  assert.equal(await pick(owner, request), 'busy');
  contents.emit('did-start-navigation', {}, 'https://replacement.invalid', false, true);
  release.resolve({ canceled: false, filePaths: ['/retired/selected.png'] });
  assert.equal(await first, 'canceled');
  assert.deepEqual(assigned, []);
  assert.equal(await pick(owner, request), 'selected');
  assert.deepEqual(paths, [defaults.images, defaults.images]);
  assert.deepEqual(assigned, [{ input: request.inputId, files: ['/fresh/current.png'] }]);
  assert.deepEqual(contents.eventNames(), []);
});

for (const phase of ['DOM.getDocument', 'DOM.performSearch', 'DOM.getSearchResults']) {
  test(`W6 Desktop navigation during ${phase} forbids late file assignment and releases original debugger`, async () => {
    const { owner, contents } = ownerFixture();
    const entered = deferred<void>(); const release = deferred<void>();
    const calls: string[] = []; let attached = false; let detaches = 0;
    Object.assign(contents, { debugger: {
      isAttached: () => attached, attach() { attached = true; }, detach() { detaches++; attached = false; },
      async sendCommand(method: string) {
        calls.push(method);
        if (method === phase) { entered.resolve(); await release.promise; }
        return method === 'DOM.performSearch' ? { searchId: 'original-search', resultCount: 1 }
          : method === 'DOM.getSearchResults' ? { nodeIds: [42] } : {};
      },
    } });
    const pending = assignSelectedFiles(owner, request.inputId, ['/original/selected.png']).catch(error => error);
    await entered.promise;
    contents.emit('did-start-navigation', {}, 'https://replacement.invalid', false, true);
    release.resolve();
    assert.ok(await pending instanceof Error);
    assert.equal(calls.includes('DOM.setFileInputFiles'), false);
    assert.equal(detaches, 1); assert.equal(attached, false);
    assert.deepEqual(contents.eventNames(), []);
  });
}
