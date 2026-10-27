import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

function deferred() {
  let resolve, reject;
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

function fixture() {
  const source = readFileSync('src/adapters/channel/tui/app/TuiApp.tsx', 'utf8');
  const start = source.indexOf('  const switchToSession = useCallback(');
  const end = source.indexOf('  const openToolOutput = useCallback(', start);
  assert.ok(start >= 0 && end > start);
  const code = ts.transpileModule(source.slice(start, end), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  let state = { activeSessionKey: 'initial', messages: [], dashboardMode: 'closed' };
  const reads = new Map();
  const switchToSession = runInNewContext(`${code}\nswitchToSession`, {
    useCallback: fn => fn,
    sessionSwitchGeneration: { current: 0 },
    props: { projectKey: 'fixture-project', gateway: {
      resumeSession: async () => ({}),
      readSessionMessages: ({ sessionKey }) => {
        const read = deferred();
        reads.set(sessionKey, read);
        return read.promise;
      },
    } },
    setState: update => { state = update(state); },
    logCaughtError() {},
  });
  return { switchToSession, reads, state: () => state };
}

const messages = text => ({ messages: [{ role: 'user', kind: 'text', text }] });

for (const failure of [false, true]) {
  test(`retired session history ${failure ? 'failure' : 'success'} cannot overwrite current session`, async () => {
    const f = fixture();
    const first = f.switchToSession('session-a');
    await new Promise(resolve => setImmediate(resolve));
    const second = f.switchToSession('session-b');
    await new Promise(resolve => setImmediate(resolve));
    f.reads.get('session-b').resolve(messages('current B history'));
    await second;
    if (failure) f.reads.get('session-a').reject(new Error('retired read failed'));
    else f.reads.get('session-a').resolve(messages('retired A history'));
    await first;
    assert.equal(f.state().activeSessionKey, 'session-b');
    assert.equal(f.state().messages[0].text, 'current B history');
  });
}

test('sequential session history still projects the selected original result', async () => {
  const f = fixture();
  for (const key of ['session-a', 'session-b']) {
    const pending = f.switchToSession(key);
    await new Promise(resolve => setImmediate(resolve));
    f.reads.get(key).resolve(messages(key));
    await pending;
    assert.equal(f.state().activeSessionKey, key);
    assert.equal(f.state().messages[0].text, key);
  }
});

