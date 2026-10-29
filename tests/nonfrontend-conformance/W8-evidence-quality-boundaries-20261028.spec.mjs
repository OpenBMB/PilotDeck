import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import {createFilePicker} from '../../apps/desktop/src/filePicker.ts';

const observations = [];
test('W8 evidence quality picker selection memory resets with its original owner', async () => {
  const defaults = {images: '/defaults/images', files: '/defaults/files', directory: '/defaults/directories'};
  const paths = [];
  const make = () => createFilePicker({defaults, chinese: () => false,
    showDialog: async (_owner, options) => {
      paths.push(options.defaultPath);
      return {canceled: false, filePaths: ['/selected/current/file.txt']};
    }, assign: async () => {}});
  const contents = new EventEmitter();
  const owner = {webContents: contents, isDestroyed: () => false};
  const request = {inputId: 'original', accept: '.txt', multiple: false, directory: false};
  const first = make();
  assert.equal(await first(owner, request), 'selected');
  assert.equal(await first(owner, request), 'selected');
  assert.equal(await make()(owner, request), 'selected');
  assert.deepEqual(paths, ['/defaults/files', '/selected/current', '/defaults/files']);
  for (const name of ['did-start-navigation', 'render-process-gone', 'destroyed']) assert.equal(contents.listenerCount(name), 0);
  observations.push({assertion: 'Original createFilePicker remembers per instance, resets on owner recreation', paths,
    scope: 'Controlled dialog/assignment, no native dialog, disk persistence or installed Electron claim'});
});

test('W8 evidence quality original remote host protocol has no cleanup acknowledgement operation', () => {
  const file = new URL('../../src/composition/publicHostHttpTransport.ts', import.meta.url);
  const source = fs.readFileSync(file, 'utf8');
  const ast = ts.createSourceFile(file.pathname, source, ts.ScriptTarget.Latest, true);
  const strings = [];
  const visit = node => {if (ts.isStringLiteral(node)) strings.push(node.text); ts.forEachChild(node, visit);};
  visit(ast);
  const endpoints = [...new Set(strings.filter(value => value.startsWith('/api/module-host/')))];
  assert.deepEqual(endpoints, ['/api/module-host/describe', '/api/module-host/call']);
  const guard = ast.statements.find(ts.isFunctionDeclaration).body.statements.find(node =>
    ts.isIfStatement(node) && node.expression.getText(ast).includes("path !== '/api/module-host/describe'"));
  assert.equal(guard.thenStatement.getText(ast), 'return false;');
  assert.match(guard.expression.getText(ast), /path !== '\/api\/module-host\/call'/);
  observations.push({assertion: 'Original endpoint admission guard accepts describe/call only', endpoints,
    source: file.pathname, line: ast.getLineAndCharacterOfPosition(guard.getStart(ast)).line + 1,
    scope: 'Static endpoint contract only; r200 supplies actual early-exit counterexample. No remote acknowledgement repair in src.'});
});

test.after(() => {
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'evidence-quality-boundaries.json'), JSON.stringify(observations, null, 2));
});
