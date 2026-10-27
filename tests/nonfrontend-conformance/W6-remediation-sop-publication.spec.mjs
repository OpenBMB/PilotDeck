import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
const file = 'ui/server/routes/modules.js';
const ast = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
let handler;
const visit = node => {
  if (ts.isCallExpression(node) && node.expression.getText(ast) === 'route.put'
    && node.arguments[0]?.text === '/sop/definitions/:definitionId') handler = node.arguments[1].getText(ast);
  ts.forEachChild(node, visit);
}; visit(ast); assert.ok(handler);
const helper = ast.statements.filter(node => ts.isFunctionDeclaration(node) && node.name?.text === 'writeSopDefinitions')
  .map(node => node.getText(ast)).join('\n');
function fixture(root, { failWrite = false, failRename = false } = {}) {
  const target = path.join(root, 'definitions.yaml'), unavailableSlots = new Set();
  fs.writeFileSync(target, 'old published bytes', { mode: 0o640 });
  const tracked = [];
  const writeFileSync = (destination, bytes, options) => {
    tracked.push(destination);
    if (failWrite) {
      fs.writeFileSync(destination, 'partial', options);
      throw new Error('controlled partial write');
    }
    fs.writeFileSync(destination, bytes, options);
  };
  const run = vm.runInNewContext(helper + '\n' + handler, {
    Error, AggregateError, String, Set, process, randomUUID,
    writeFileSync, openSync: fs.openSync, closeSync: fs.closeSync, fsyncSync: fs.fsyncSync,
    statSync: fs.statSync, realpathSync: fs.realpathSync, unlinkSync: fs.unlinkSync,
    renameSync(from, to) { if (failRename) throw new Error('controlled rename failure'); fs.renameSync(from, to); },
    configFor: () => ({ modules: { sop: { definitionsPath: target } } }),
    readSopDefinitions: () => ({ sops: [{ id: 'selected', content: 'before' }] }),
    isRecord: value => value !== null && typeof value === 'object',
    text: value => typeof value === 'string' ? value.trim() : '',
    validateSopBundle() {}, stringifyYaml: () => 'new published bytes',
    unavailableSlots, logUiServerCatch() {},
  });
  return { target, tracked, unavailableSlots, async run() {
    const res = { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
    await run({ params: { definitionId: 'selected' }, body: { definition: { id: 'selected', content: 'after' } } }, res);
    return res;
  } };
}
for (const failure of ['write', 'rename']) {
  test('SOP publication preserves prior definition after ' + failure + ' failure', async () => {
    assert.ok(process.env.W6_ARTIFACT_ROOT);
    const root = fs.mkdtempSync(path.join(process.env.W6_ARTIFACT_ROOT, 'sop-publication-'));
    try {
      const f = fixture(root, { failWrite: failure === 'write', failRename: failure === 'rename' });
      const res = await f.run();
      assert.equal(res.code, 422);
      assert.equal(fs.readFileSync(f.target, 'utf8'), 'old published bytes');
      assert.deepEqual(fs.readdirSync(root), ['definitions.yaml']);
      assert.equal(f.unavailableSlots.size, 0);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  });
}
test('SOP publication preserves original mode and response after successful replacement', async () => {
  const root = fs.mkdtempSync(path.join(process.env.W6_ARTIFACT_ROOT, 'sop-publication-'));
  try {
    const f = fixture(root), res = await f.run();
    assert.equal(res.code, 200); assert.equal(res.body.restartRequired, true);
    assert.equal(fs.readFileSync(f.target, 'utf8'), 'new published bytes');
    assert.equal(fs.statSync(f.target).mode & 0o777, 0o640);
    assert.deepEqual(fs.readdirSync(root), ['definitions.yaml']);
    assert.equal(f.unavailableSlots.has('sop'), true);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('SOP publication follows original symlink target and preserves the link', () => {
  const root = fs.mkdtempSync(path.join(process.env.W6_ARTIFACT_ROOT, 'sop-publication-'));
  try {
    const target = path.join(root, 'target.yaml'), link = path.join(root, 'link.yaml');
    fs.writeFileSync(target, 'old', { mode: 0o600 }); fs.symlinkSync(target, link);
    const publish = vm.runInNewContext(helper + '\nwriteSopDefinitions;', {
      Error, AggregateError, randomUUID, ...fs,
    });
    publish(link, 'new');
    assert.equal(fs.lstatSync(link).isSymbolicLink(), true);
    assert.equal(fs.readFileSync(target, 'utf8'), 'new');
    assert.equal(fs.statSync(target).mode & 0o777, 0o600);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('SOP publication refuses an unowned temporary collision without removing its bytes', () => {
  const root = fs.mkdtempSync(path.join(process.env.W6_ARTIFACT_ROOT, 'sop-publication-'));
  try {
    const target = path.join(root, 'target.yaml'), candidate = target + '.collision.tmp';
    fs.writeFileSync(target, 'old'); fs.writeFileSync(candidate, 'unowned');
    const publish = vm.runInNewContext(helper + '\nwriteSopDefinitions;', {
      Error, AggregateError, ...fs, randomUUID: () => 'collision',
    });
    assert.throws(() => publish(target, 'new'), error => error.code === 'EEXIST');
    assert.equal(fs.readFileSync(target, 'utf8'), 'old');
    assert.equal(fs.readFileSync(candidate, 'utf8'), 'unowned');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('SOP publication aggregates primary and owned cleanup failures exactly', () => {
  const root = fs.mkdtempSync(path.join(process.env.W6_ARTIFACT_ROOT, 'sop-publication-'));
  try {
    const target = path.join(root, 'target.yaml'); fs.writeFileSync(target, 'old');
    const primary = new Error('write refused'), cleanup = new Error('unlink refused');
    const publish = vm.runInNewContext(helper + '\nwriteSopDefinitions;', {
      Error, AggregateError, ...fs, randomUUID,
      writeFileSync() { throw primary; }, unlinkSync() { throw cleanup; },
    });
    assert.throws(() => publish(target, 'new'), error =>
      error instanceof AggregateError && error.cause === primary && error.errors[0] === primary && error.errors[1] === cleanup);
    assert.equal(fs.readFileSync(target, 'utf8'), 'old');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
