import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

test('W8 original Desktop IPC duplicate picker navigation cancellation and clone error boundary', async () => {
  const root = path.join(process.env.W8_ARTIFACT_ROOT, 'desktop-ipc-navigation');
  const dist = path.join(root, 'dist'); fs.mkdirSync(dist, {recursive: true});
  const repo = fileURLToPath(new URL('../../', import.meta.url));
  const sourceDir = path.join(repo, 'apps/desktop/src');
  const compiledFiles = new Set();
  function compileFile(file) {
    if (compiledFiles.has(file)) return;
    compiledFiles.add(file);
    const source = fs.readFileSync(path.join(sourceDir, `${file}.ts`), 'utf8');
    const parsed = ts.createSourceFile(`${file}.ts`, source, ts.ScriptTarget.Latest, true);
    for (const node of parsed.statements) {
      if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly && node.moduleSpecifier.text.startsWith('./')) {
        compileFile(node.moduleSpecifier.text.slice(2));
      }
    }
    fs.writeFileSync(path.join(dist, `${file}.js`), ts.transpileModule(source, {compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true}}).outputText);
  }
  compileFile('preload'); compileFile('filePicker');
  const main = fs.readFileSync(path.join(sourceDir, 'main.ts'), 'utf8');
  const ast = ts.createSourceFile('main.ts', main, ts.ScriptTarget.Latest, true);
  const guard = ast.statements.find(node => node.name?.text === 'requireUpdateSender');
  const handler = ast.statements.find(node => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression)
    && node.expression.expression.getText(ast) === 'ipcMain.handle' && node.expression.arguments[0]?.text === 'pilotdeck:pick-files');
  assert(guard); assert(handler);
  const original = ts.transpileModule(`${guard.getText(ast)}\n${handler.getText(ast)}`, {compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS}}).outputText;
  fs.writeFileSync(path.join(root, 'original-handler.cjs'), `const {ipcMain}=require('electron');\nmodule.exports=({mainWindow,pickFiles,updateOrigin})=>{\n${original}\n};\n`);
  fs.copyFileSync(new URL('./W8-desktop-ipc-navigation-20261028.cjs', import.meta.url), path.join(root, 'main.cjs'));
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({name: 'w8-private-ipc', version: '1.0.0', main: 'main.cjs'}));
  fs.writeFileSync(path.join(root, 'selected.txt'), 'W8 private original IPC selection\n');
  fs.writeFileSync(path.join(root, 'source-selection.json'), JSON.stringify({
    file: 'apps/desktop/src/main.ts', selections: [guard, handler].map(node => ({
      line: ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1, text: node.getText(ast)})),
    compiled: [...compiledFiles],
    scope: 'Original AST-selected main handler and sender guard, full original preload dependency files. No main bootstrap.'}, null, 2));
  const require = createRequire(path.join(repo, 'apps/desktop/package.json'));
  const executable = require('electron');
  const env = {...process.env, W8_ELECTRON_ROOT: root}; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(executable, [root], {env, stdio: ['ignore', 'pipe', 'pipe']});
  let stdout = '', stderr = '';
  child.stdout.on('data', bytes => {stdout += bytes; fs.appendFileSync(path.join(root, 'stdout.log'), bytes);});
  child.stderr.on('data', bytes => {stderr += bytes; fs.appendFileSync(path.join(root, 'stderr.log'), bytes);});
  const result = await new Promise(resolve => {
    child.once('error', error => resolve({error: error.message}));
    child.once('close', (code, signal) => resolve({code, signal}));
  });
  fs.writeFileSync(path.join(root, 'stdout.log'), stdout); fs.writeFileSync(path.join(root, 'stderr.log'), stderr);
  fs.writeFileSync(path.join(root, 'process.json'), JSON.stringify({executable, argv: [root], result}, null, 2));
  assert.deepEqual(result, {code: 0, signal: null}, stderr);
  const observation = JSON.parse(fs.readFileSync(path.join(root, 'observations.json'), 'utf8'));
  assert.equal(observation.failure, null); assert(observation.timeline.some(row => row.type === 'complete'));
});
