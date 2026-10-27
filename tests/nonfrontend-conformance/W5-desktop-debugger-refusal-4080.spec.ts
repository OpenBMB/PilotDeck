import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import type { BrowserWindow } from 'electron';
import { assignSelectedFiles } from '../../apps/desktop/src/filePicker.js';

test('W5 4080 synchronous debugger admission refusal releases newly acquired document listeners', async t => {
  const contents = new EventEmitter(), refusal = new Error('original debugger admission refusal');
  let commands = 0, detaches = 0;
  Object.assign(contents, { debugger: {
    isAttached() { throw refusal; }, attach() { assert.fail('No attachment'); }, detach() { detaches++; },
    async sendCommand() { commands++; assert.fail('No DOM command'); },
  } });
  const owner = { webContents: contents, isDestroyed: () => false } as unknown as BrowserWindow;
  try {
    await assert.rejects(assignSelectedFiles(owner, 'input', ['/controlled/file.png']), error => error === refusal);
    assert.equal(commands, 0); assert.equal(detaches, 0);
    const listeners = contents.eventNames().map(name => ({ name, count: contents.listenerCount(name) }));
    t.diagnostic(JSON.stringify({ exact_reason: true, commands, detaches, listeners }));
    assert.deepEqual(listeners, [], 'Debugger admission failure must release newly installed document listeners');
  } finally { contents.removeAllListeners(); }
});
