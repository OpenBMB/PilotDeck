import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import vm from 'node:vm';

const file = 'apps/desktop/src/main.ts';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
const names = ['requireUpdateSender', 'requireCaptionSender'];
const functions = ast.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text));
assert.equal(functions.length, names.length);
const source = functions.map(node => node.getText(ast)).join('\n');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
function fixture() {
  const mainContents = {};
  const mainWindow = { webContents: { mainFrame: { url: 'https://app.invalid/runtime' } } };
  const api = vm.runInNewContext(compiled + '\n({requireUpdateSender,requireCaptionSender});', {
    URL,
    mainWindow,
    updateOrigin: 'https://app.invalid',
  });
  return { api, mainWindow, mainContents };
}
const event = (contents, frame) => ({ sender: contents, senderFrame: frame });

test('W6 desktop IPC sender boundary accepts only the main frame at the trusted runtime origin', () => {
  const f = fixture(), frame = f.mainWindow.webContents.mainFrame;
  assert.doesNotThrow(() => f.api.requireUpdateSender(event(f.mainWindow.webContents, frame)));
  assert.throws(() => f.api.requireUpdateSender(event({}, frame)), /Invalid update sender/);
  assert.throws(() => f.api.requireUpdateSender(event(f.mainWindow.webContents, { url: frame.url })), /Invalid update sender/);
  frame.url = 'https://evil.invalid/runtime';
  assert.throws(() => f.api.requireUpdateSender(event(f.mainWindow.webContents, frame)), /Invalid update origin/);
});

test('W6 desktop caption boundary permits startup data documents but rejects child and external frames', () => {
  const f = fixture(), frame = f.mainWindow.webContents.mainFrame;
  frame.url = 'data:text/html,boot';
  assert.doesNotThrow(() => f.api.requireCaptionSender(event(f.mainWindow.webContents, frame)));
  assert.throws(() => f.api.requireCaptionSender(event(f.mainWindow.webContents, { url: frame.url })), /Invalid caption sender/);
  frame.url = 'https://evil.invalid/runtime';
  assert.throws(() => f.api.requireCaptionSender(event(f.mainWindow.webContents, frame)), /Invalid caption origin/);
  frame.url = 'https://app.invalid/runtime';
  assert.doesNotThrow(() => f.api.requireCaptionSender(event(f.mainWindow.webContents, frame)));
});
