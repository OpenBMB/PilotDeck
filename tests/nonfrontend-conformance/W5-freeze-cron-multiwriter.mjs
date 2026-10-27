import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, statfsSync, symlinkSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join, relative, resolve } from 'node:path';
import ts from 'typescript';

const source = process.cwd();
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-multiwriter-20261024';
const candidate = join(root, 'candidate');
assert.ok(!existsSync(candidate), 'Frozen candidates must never be overwritten');
const disk = statfsSync(root);
assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const tests = ['tests/nonfrontend-conformance/W5-cron-multiwriter.spec.ts', 'tests/cron/cron-editing.spec.ts'];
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
    assert.ok(found, `${file}: ${dependency.fileName}`);
    visit(relative(source, found));
  }
}
tests.forEach(visit);
for (const file of files) {
  mkdirSync(dirname(join(candidate, file)), { recursive: true });
  cpSync(join(source, file), join(candidate, file));
}
symlinkSync(join(source, 'node_modules'), join(candidate, 'node_modules'));
const manifest = { source, candidate, tests, files: [...files].sort(),
  available_bytes: disk.bavail * disk.bsize,
  dependency_boundary: 'Workspace node_modules borrowed read-only; dependency bytes not independently frozen',
  original_counterexample: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-cron-process-writers-3540-c',
  baseline: join(root, 'baseline'),
  production_delta: ['src/cron/storage/CronStoreLock.ts', 'src/cron/storage/CronTaskStore.ts', 'src/cron/storage/CronStoreMigration.ts'] };
writeFileSync(join(root, 'candidate.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify({ candidate, files: files.size }));
