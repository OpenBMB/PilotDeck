import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
const source = fs.readFileSync(new URL('../src/sshIdentityPicker.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
function load(paths) {
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', compiled)(mod, mod.exports, id => {
    if (id === 'node:path') return paths;
    throw new Error(`Unexpected dependency (private key access is forbidden): ${id}`);
  });
  return mod.exports.createSshIdentityPicker;
}
for (const [platform, paths, home] of [['POSIX', path.posix, '/home/test'], ['Windows', path.win32, 'C:\\Users\\test']]) {
  test(`${platform}: native picker allows extensionless keys and returns only the selected path`, async () => {
    let options;
    const selected = paths.join(home, '.ssh', 'id_ed25519');
    const pick = load(paths)({ home, chinese: () => false, showDialog: async (_owner, value) => { options = value; return { canceled: false, filePaths: [selected] }; } });
    assert.equal(await pick({ isDestroyed: () => false }), selected);
    assert.equal(options.defaultPath, paths.join(home, '.ssh'));
    assert.deepEqual(options.properties, ['openFile', 'showHiddenFiles']);
    assert.equal(options.filters, undefined);
  });
}
test('cancellation and concurrent opens return no replacement path; failures release the picker', async () => {
  let finish;
  const owner = { isDestroyed: () => false };
  const pick = load(path)({ home: '/home/test', chinese: () => true, showDialog: () => new Promise(resolve => { finish = resolve; }) });
  const first = pick(owner);
  assert.equal(await pick(owner), null);
  finish({ canceled: true, filePaths: [] }); assert.equal(await first, null);
  const second = pick(owner); finish({ canceled: false, filePaths: ['/home/test/.ssh/key'] });
  assert.equal(await second, '/home/test/.ssh/key');
});
