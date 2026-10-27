import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join, relative } from 'node:path';
import ts from 'typescript';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), source);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/stable-owner-repair-20261024';
const typeRoot = join(root, 'types'), candidate = join(typeRoot, 'candidate');
assert.equal(existsSync(typeRoot), false);
const runs = ['ao-b', 'cron'].map(mode => JSON.parse(readFileSync(join(root, mode, 'candidate.json'))));
for (const run of runs) for (const file of run.files) {
  assert.ok(readFileSync(join(source, file)).equals(readFileSync(join(run.candidate, file))), file);
}
const roots = [...new Set(runs.flatMap(run => run.tests))];
const config = ts.readConfigFile(join(source, 'tsconfig.json'), ts.sys.readFile);
assert.equal(config.error, undefined);
const optionsAt = directory => ({ ...ts.parseJsonConfigFileContent(config.config, ts.sys, directory).options,
  noEmit: true, baseUrl: directory, paths: { '@openbmb/pilotdeck-sdk': ['packages/sdk/src/index.ts'] } });
const live = ts.createProgram(roots.map(file => join(source, file)), optionsAt(source));
const files = [...new Set([...live.getSourceFiles().map(file => file.fileName)
  .filter(file => file.startsWith(source + '/') && !file.startsWith(join(source, 'node_modules') + '/'))
  .map(file => relative(source, file)), 'tsconfig.json', 'package.json', 'packages/sdk/package.json'])].sort();
mkdirSync(candidate, { recursive: true });
for (const file of files) {
  mkdirSync(dirname(join(candidate, file)), { recursive: true });
  copyFileSync(join(source, file), join(candidate, file));
}
symlinkSync(join(source, 'node_modules'), join(candidate, 'node_modules'));
writeFileSync(join(typeRoot, 'candidate.json'), JSON.stringify({ source, candidate, files, roots,
  dependency_boundary: 'node_modules borrowed read-only; dependency bytes not frozen', whole_clause_pass: false }, null, 2));
const program = ts.createProgram(roots.map(file => join(candidate, file)), optionsAt(candidate));
const diagnostics = ts.getPreEmitDiagnostics(program);
const log = ts.formatDiagnosticsWithColorAndContext(diagnostics,
  { getCanonicalFileName: x => x, getCurrentDirectory: () => candidate, getNewLine: () => '\n' });
const receipt = { roots, diagnostics: diagnostics.length, sources: program.getSourceFiles().length,
  frozen_inputs: files.length, noEmit: true,
  drift: files.filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(candidate, file)))),
  behavior_candidates_unchanged: true, whole_clause_pass: false };
writeFileSync(join(typeRoot, 'types.log'), log);
writeFileSync(join(typeRoot, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(log); console.log(JSON.stringify(receipt));
assert.equal(diagnostics.length, 0); assert.deepEqual(receipt.drift, []);
