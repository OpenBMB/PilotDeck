import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import ts from 'typescript';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const [runName, testFile] = process.argv.slice(2);
assert.ok(/^r3300-[\w-]+$/.test(runName));
assert.ok(/^tests\/nonfrontend-conformance\/W5-[\w-]+\.spec\.ts$/.test(testFile));
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/' + runName;
assert.ok(existsSync(join(root, 'receipt.json')));
assert.ok(!existsSync(join(root, 'focused-types-3810.json')));
const disk = statfsSync(root), available = disk.bavail * disk.bsize;
assert.ok(available >= 10 * 1024 ** 3);
const started = new Date().toISOString();
const config = ts.readConfigFile(join(workspace, 'tsconfig.json'), ts.sys.readFile);
assert.equal(config.error, undefined);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, workspace);
const program = ts.createProgram([resolve(workspace, testFile)], {
  ...parsed.options, noEmit: true, incremental: false,
  baseUrl: workspace, paths: { '@pilotdeck/sdk': ['packages/sdk/src/index.ts'], '@pilotdeck/sdk/*': ['packages/sdk/src/*.ts'] },
});
const diagnostics = [...parsed.errors, ...ts.getPreEmitDiagnostics(program)];
const messages = diagnostics.map(d => (d.file ? d.file.fileName + ':' + (d.file.getLineAndCharacterOfPosition(d.start ?? 0).line + 1) + ' ' : '') + ts.flattenDiagnosticMessageText(d.messageText, '\n'));
const output = { started_at: started, finished_at: new Date().toISOString(), root: testFile,
  scope: 'Sole explicit root; current workspace strict noEmit dependency closure, not frozen full-tree validation',
  diagnostics: diagnostics.length, sources: program.getSourceFiles().length, noEmit: true, available_bytes: available, messages };
writeFileSync(join(root, 'focused-types-3810.json'), JSON.stringify(output, null, 2) + '\n');
writeFileSync(join(root, 'focused-types-3810-checker.mjs'), readFileSync(new URL(import.meta.url)));
console.log(JSON.stringify(output)); process.exitCode = diagnostics.length ? 1 : 0;
