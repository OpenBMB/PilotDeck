import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import nativeFs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const file = 'ui/server/sessionManager.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const selected = ast.statements.find(node => ts.isClassDeclaration(node) && node.name?.text === 'SessionManager');
assert.ok(selected);
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
function fixture() {
  const files = new Map(), logs = [], writes = [];
  const blocked = deferred(), release = deferred();
  let hold = false, failWrite = false;
  const fs = {
    async mkdir(directory) { assert.equal(directory, '/controlled/home/.gemini/sessions'); },
    async readdir() { return Array.from(files.keys()).map(value => path.basename(value)); },
    async readFile(filePath) { if (!files.has(filePath)) throw new Error('missing'); return files.get(filePath); },
    async writeFile(filePath, value) {
      writes.push(filePath);
      if (hold && writes.length === 1) { blocked.resolve(); await release.promise; }
      if (failWrite) { failWrite = false; throw null; }
      files.set(filePath, value);
    },
    async unlink(filePath) { files.delete(filePath); },
  };
  const Manager = vm.runInNewContext(selected.getText(ast) + '\nSessionManager;', {
    Map, Date, JSON, String, path, fs, os: { homedir: () => '/controlled/home' },
    logUiServerCatch: (...args) => logs.push(args),
  });
  return { Manager, files, logs, writes, blocked, release, hold() { hold = true; }, failWrite() { failWrite = true; } };
}

test('Legacy SessionManager original presentation and cold load retain messages and dates', async () => {
  const f = fixture(), manager = new f.Manager(); await manager.ready;
  manager.createSession('plain', '/project');
  manager.addMessage('plain', 'user', 'first question');
  manager.addMessage('plain', 'assistant', 'answer');
  await manager.saveSession('plain');
  assert.equal(manager.getProjectSessions('/project')[0].summary, 'first question');
  assert.match(manager.buildConversationContext('plain', 1), /Assistant: answer/);
  assert.equal(manager.getSessionMessages('plain')[0].message.content, 'first question');
  const cold = new f.Manager(); await cold.ready;
  assert.equal(cold.getSession('plain').messages.length, 2);
  assert.equal(typeof cold.getSession('plain').createdAt.toISOString(), 'string');
  await cold.deleteSession('plain');
  assert.equal(cold.getSession('plain'), undefined); assert.equal(f.files.size, 0);
});

test('Legacy SessionManager static filename normalization aliases distinct IDs', async () => {
  const f = fixture(), manager = new f.Manager(); await manager.ready;
  assert.equal(manager._safeFilePath('a/b'), manager._safeFilePath('ab'));
  assert.equal(path.dirname(manager._safeFilePath('../../escape')), manager.sessionsDir);
  manager.createSession('a/b', '/one'); await manager.saveSession('a/b');
  manager.createSession('ab', '/two'); await manager.saveSession('ab');
  assert.equal(f.files.size, 1);
  const cold = new f.Manager(); await cold.ready;
  assert.equal(cold.getSession('a/b'), undefined);
  assert.equal(cold.getSession('ab').projectPath, '/two');
});

test('Legacy SessionManager delete drains an admitted detached save and prevents file recreation', async () => {
  const f = fixture(); f.hold();
  const manager = new f.Manager(); await manager.ready;
  manager.createSession('held', '/project');
  await f.blocked.promise;
  const deleting = manager.deleteSession('held');
  assert.equal(manager.getSession('held'), undefined);
  f.release.resolve();
  await deleting;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.files.has(manager._safeFilePath('held')), false);
});

test('Legacy SessionManager later snapshot wins after an earlier held save', async () => {
  const f = fixture(); f.hold();
  const manager = new f.Manager(); await manager.ready;
  manager.createSession('held', '/project'); await f.blocked.promise;
  manager.addMessage('held', 'user', 'newest message');
  const saved = manager.saveSession('held');
  f.release.resolve(); await saved;
  assert.equal(JSON.parse(f.files.get(manager._safeFilePath('held'))).messages.length, 1);
});

test('Legacy SessionManager failed write releases its queue and preserves original logging policy', async () => {
  const f = fixture(), manager = new f.Manager(); await manager.ready;
  f.failWrite(); manager.createSession('retry', '/project');
  manager.addMessage('retry', 'user', 'retained');
  await manager.saveSession('retry');
  assert.equal(f.logs.some(value => value[1] === null), true);
  assert.equal(JSON.parse(f.files.get(manager._safeFilePath('retry'))).messages.length, 1);
  assert.equal(manager.fileOperations.size, 0);
  await manager.deleteSession('retry'); assert.equal(f.files.size, 0);
});

test('Legacy SessionManager original class confines native save, reload and deletion to owned temporary home', async () => {
  assert.ok(process.env.W6_ARTIFACT_ROOT);
  const root = await nativeFs.mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'legacy-native-'));
  const Manager = vm.runInNewContext(selected.getText(ast) + '\nSessionManager;', {
    Map, Date, JSON, String, path, fs: nativeFs, os: { homedir: () => root }, logUiServerCatch() {},
  });
  try {
    const manager = new Manager(); await manager.ready;
    manager.createSession('native', '/controlled'); manager.addMessage('native', 'user', 'native contents');
    await manager.saveSession('native');
    const cold = new Manager(); await cold.ready;
    assert.equal(cold.getSession('native').messages[0].content, 'native contents');
    await cold.deleteSession('native'); assert.deepEqual(await nativeFs.readdir(manager.sessionsDir), []);
    assert.equal(manager.fileOperations.size, 0); assert.equal(cold.fileOperations.size, 0);
  } finally { await nativeFs.rm(root, { recursive: true, force: true }); }
});
