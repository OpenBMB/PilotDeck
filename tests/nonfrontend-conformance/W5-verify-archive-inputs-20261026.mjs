import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync as nativeExecFileSync } from 'node:child_process';
import { join } from 'node:path';
import ts from 'typescript';
import { archivePath, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const work = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const store = '/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026';
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/migration-20261026';
const targets = JSON.parse(fs.readFileSync(join(out, 'owned-reference-targets.json')));
const phase3 = process.argv.includes('--phase3');
const results = JSON.parse(fs.readFileSync(join(out, phase3 ? 'phase3-owned-reference-results.json' : 'owned-reference-results.json')));
const parse = text => JSON.parse(text, (key, value, context) => key === 'mtimeNs' ? BigInt(context.source) : value);
const statements = text => ts.createSourceFile('input.ts', text, ts.ScriptTarget.Latest, true).statements
  .filter(node => !ts.isImportDeclaration(node)).map(node => node.getText()).join('\n');
let sources = 0;
for (const row of results) {
  if (!row.entry) continue;
  const original = nativeExecFileSync('git', ['-C', work, 'show', row.original_script_archive.commit + ':' + row.original_script_archive.path], { encoding: 'utf8', maxBuffer: 4 * 1024 ** 2 });
  const current = fs.readFileSync(row.entry, 'utf8');
  assert.equal(statements(current), statements(original), row.entry);
  if (row.entry.endsWith('.mjs')) nativeExecFileSync(process.execPath, ['--check', row.entry]);
  else assert.equal(ts.transpileModule(current, { compilerOptions: { module: ts.ModuleKind.NodeNext, target: ts.ScriptTarget.ES2022 }, reportDiagnostics: true }).diagnostics.length, 0);
  sources++;
}
const probes = [];
const pruned = new Set(fs.readFileSync(join(out, 'phase2-completed.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line).root));
for (const owner of phase3 ? ['W1', 'W8'] : ['W5', 'W3', 'W4']) {
  const target = targets.find(row => row.owner === owner && (owner !== 'W5' || row.archives.length > 1 && pruned.has(row.root)));
  assert.ok(target);
  const archive = target.archives.at(-1);
  const manifest = parse(fs.readFileSync(join(store, 'candidates', archive.id + '.json'), 'utf8'));
  const entry = manifest.entries.find(row => row.link === null && row.path.endsWith('.ts'));
  const path = join(target.root, entry.path);
  const expected = nativeExecFileSync('git', ['-C', work, 'cat-file', 'blob', entry.blob]);
  assert.ok(readFileSync(path).equals(expected));
  assert.equal(statSync(path, { bigint: true }).mtimeNs, entry.mtimeNs);
  assert.equal(statSync(path).size, entry.size);
  const actual = archivePath(target.root);
  assert.notEqual(actual, target.root);
  assert.ok(fs.readFileSync(join(actual, entry.path)).equals(expected));
  const cwd = execFileSync(process.execPath, ['-p', 'process.cwd()'], { cwd: target.root, encoding: 'utf8' }).trim();
  assert.equal(fs.realpathSync(cwd), fs.realpathSync(actual));
  assert.equal(ts.sys.readFile(path), expected.toString('utf8'));
  const program = ts.createProgram([path], { noResolve: true, noEmit: true });
  assert.equal(program.getSourceFile(path).text, expected.toString('utf8'));
  probes.push({ owner, root: target.root, archives: target.archives.length, file: entry.path,
    bytes: entry.size, exact_mtime: true, compiler_read: true, private_restore: true, benign_child_cwd: true });
}
const receipt = { source_count: sources, non_import_statements_unchanged: true, static_checks_passed: true,
  probes, product_tests_executed: false, original_evidence_written: false };
fs.writeFileSync(join(out, phase3 ? 'phase3-owned-reference-verification.json' : 'owned-reference-verification.json'), JSON.stringify(receipt, null, 2) + '\n');
console.log(JSON.stringify(receipt));
