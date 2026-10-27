import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, statfsSync, symlinkSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join, relative, resolve } from 'node:path';
import ts from 'typescript';

const source = process.cwd();
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-live-owner-20261024';
const candidate = join(root, process.argv[2] ?? 'candidate');
assert.ok(!existsSync(candidate), 'Never overwrite a frozen candidate');
const disk = statfsSync(root); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const tests = ['tests/nonfrontend-conformance/W5-cron-live-owner.spec.ts',
  'tests/nonfrontend-conformance/W5-cron-multiwriter.spec.ts',
  'tests/nonfrontend-conformance/W5-cron-terminal-recovery-2220.spec.ts', 'tests/cron/cron-editing.spec.ts'];
const files = new Set(['package.json']);
function visit(file) {
  if (files.has(file)) return;
  files.add(file);
  const raw = readFileSync(join(source, file), 'utf8');
  const emitted = ts.transpileModule(raw, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  for (const dependency of ts.preProcessFile(emitted, true, true).importedFiles) {
    if (!dependency.fileName.startsWith('.')) continue;
    const full = resolve(source, dirname(file), dependency.fileName);
    const found = [full.replace(/\.js$/, '.ts'), full.replace(/\.js$/, '.tsx'), full].find(existsSync);
    assert.ok(found, `${file}: ${dependency.fileName}`); visit(relative(source, found));
  }
}
tests.forEach(visit);
for (const file of files) { mkdirSync(dirname(join(candidate, file)), { recursive: true }); cpSync(join(source, file), join(candidate, file)); }
symlinkSync(join(source, 'node_modules'), join(candidate, 'node_modules'));
const production = ['src/cron/storage/CronTaskExecutionLock.ts', 'src/cron/storage/CronTaskStore.ts',
  'src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronFire.ts', 'src/cron/runtime/CronProjectStorageProvider.ts'];
writeFileSync(join(root, `${process.argv[2] ?? 'candidate'}.json`), JSON.stringify({ source, candidate, tests, files: [...files].sort(), production,
  available_bytes: disk.bavail * disk.bsize, baseline: join(root, 'baseline'),
  previous_candidate_preserved: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-multiwriter-20261024/candidate',
  dependency_boundary: 'node_modules borrowed read-only; dependency bytes not frozen' }, null, 2) + '\n');
const red = join(root, 'red-candidate');
if (!existsSync(red)) {
cpSync('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-multiwriter-20261024/candidate', red, { recursive: true });
cpSync(join(candidate, tests[0]), join(red, tests[0]));
writeFileSync(join(root, 'red-candidate.json'), JSON.stringify({ source: 'Previous separately frozen storage repair', candidate: red,
  tests: [tests[0]], test_source: join(candidate, tests[0]), expected: 'Live run becomes result_unknown; migration overwrites concurrent edit' }, null, 2) + '\n');
}
console.log(JSON.stringify({ files: files.size, candidate, red }));
