import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

function deferred() { let resolve, reject; const promise = new Promise((done, fail) => { resolve = done; reject = fail; }); return { promise, resolve, reject }; }
function fixture({ fail = false, commandGate } = {}) {
  const source = readFileSync('src/adapters/channel/tui/app/TuiApp.tsx', 'utf8');
  const start = source.indexOf('  const handleSubmit = useCallback(');
  const end = source.indexOf('  const scrollPage =', start); assert.ok(start >= 0 && end > start);
  const code = ts.transpileModule(source.slice(start, end), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  let state = { activeSessionKey: 'a', messages: [], activity: [], pendingPermissions: [], isRunning: false, focusedIndex: null, mode: 'default' };
  const sessionSwitchGeneration = { current: 0 }; const gate = deferred(); const entered = deferred(); let submits = 0;
  let delayed = false; const updates = [];
  const handleSubmit = runInNewContext(`${code}\nhandleSubmit`, {
    useCallback: fn => fn, state, sessionSwitchGeneration,
    props: { projectKey: 'fixture', gateway: { async *submitTurn() {
      submits++; entered.resolve(); await gate.promise;
      if (fail) throw new Error('old turn failure');
      yield { type: 'assistant_text_delta', text: 'old turn output' };
      yield { type: 'turn_completed' };
    } } }, setState: update => { if (delayed) updates.push(update); else state = update(state); },
    handleCommand: async () => { if (commandGate) await commandGate.promise; return false; },
    applyGatewayEventToTuiState: (current, event) => event.type === 'turn_completed'
      ? { ...current, isRunning: false, pendingPermissions: [], activity: [] }
      : { ...current, messages: [...current.messages, { role: 'assistant', text: event.text }] },
    exit() {}, openViewer() {}, openToolOutput() {}, openSidebar() {}, switchToSession() {}, logCaughtError() {},
  });
  return { handleSubmit, gate, entered, get submits() { return submits; }, get state() { return state; },
    delay() { delayed = true; }, flush() { delayed = false; for (const update of updates.splice(0)) state = update(state); }, switch(key = 'b') {
    sessionSwitchGeneration.current++; state = { ...state, activeSessionKey: key, messages: [{ role: 'user', text: 'new session' }],
      isRunning: true, pendingPermissions: [{ requestId: 'new' }], activity: [{ id: 'new' }] };
  } };
}

for (const fail of [false, true]) test(`TUI retired turn ${fail ? 'failure' : 'events'} cannot alter selected session`, async () => {
  const f = fixture({ fail }); const running = f.handleSubmit('original'); await f.entered.promise;
  f.switch(); const current = structuredClone(f.state); f.gate.resolve(); await running;
  assert.deepEqual(f.state, current);
});

test('TUI session switch during command admission prevents an obsolete turn submission', async () => {
  const commandGate = deferred(); const f = fixture({ commandGate }); const running = f.handleSubmit('original');
  f.switch(); const current = structuredClone(f.state); commandGate.resolve(); f.gate.resolve(); await running;
  assert.equal(f.submits, 0); assert.deepEqual(f.state, current);
});

test('TUI current turn still projects original output and terminal', async () => {
  const f = fixture(); const running = f.handleSubmit('original'); await f.entered.promise; f.gate.resolve(); await running;
  assert.equal(f.submits, 1); assert.equal(f.state.messages.at(-1).text, 'old turn output'); assert.equal(f.state.isRunning, false);
});

test('TUI retired turn stays retired after switching back to the same session key', async () => {
  const f = fixture(); const running = f.handleSubmit('original'); await f.entered.promise;
  f.switch(); f.switch('a'); const current = structuredClone(f.state); f.gate.resolve(); await running;
  assert.deepEqual(f.state, current);
});

test('TUI command rejection from a retired session cannot append an error', async () => {
  const commandGate = deferred(); const f = fixture({ commandGate }); const running = f.handleSubmit('original');
  f.switch(); const current = structuredClone(f.state); commandGate.reject(new Error('old command')); await running;
  assert.deepEqual(f.state, current); assert.equal(f.submits, 0);
});

test('TUI queued React state updaters recheck the selected generation when applied', async () => {
  const f = fixture(); const running = f.handleSubmit('original'); await f.entered.promise;
  f.delay(); f.gate.resolve(); await running; f.switch(); const current = structuredClone(f.state); f.flush();
  assert.deepEqual(f.state, current);
});
