import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const suffix = process.argv.includes('--successor-b') ? 'b' : 'a';
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/producer-interfaces-successor-20261026-' + suffix;
const candidate = path.join(root, 'PilotDeck');
const basePath = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/producer-receiver-f-20261026/inputs.json';
const sparsePath = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/producer-metadata-interfaces-1317-20261026/manifest.json';
const base = JSON.parse(fs.readFileSync(basePath)), sparse = JSON.parse(fs.readFileSync(sparsePath));
const overlays = ['src/always-on/runtime/createApplyHandler.ts', 'tests/nonfrontend-conformance/W5-producer-metadata-interfaces-1317-20261026.spec.ts'];
const testFile = overlays[1];
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const gate = () => {
  const disk = fs.statfsSync(path.dirname(root), { bigint: true });
  const available = disk.bavail * disk.bsize;
  assert.ok(available >= 10n * 1024n ** 3n); return String(available);
};
if (!process.argv.includes('--run')) {
  const available = gate(); assert.equal(fs.existsSync(root), false);
  const inputs = new Map();
  function copy(file, original, owner) {
    const target = path.join(candidate, file), before = fs.statSync(original, { bigint: true });
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(original, target, fs.constants.COPYFILE_FICLONE);
    assert.ok(fs.readFileSync(original).equals(fs.readFileSync(target)));
    inputs.set(file, { file, original, copy: target, owner, bytes: Number(before.size),
      source_mtime_ns: String(before.mtimeNs), copy_mtime_ns: String(fs.statSync(target, { bigint: true }).mtimeNs) });
  }
  for (const entry of base.inputs) copy(entry.file, entry.copy, 'W6-frozen-receiver-f');
  for (const entry of sparse.inputs) copy(entry.file, entry.copy, 'W5-frozen-interface-delivery');
  for (const file of overlays) copy(file, path.join(workspace, file), 'W5-fallback-interface-successor');
  for (const [file, target] of Object.entries(base.dependencies)) {
    fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true });
    fs.symlinkSync(target, path.join(candidate, file));
  }
  fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ candidate, basePath, sparsePath, available,
    dependencies: base.dependencies, inputs: [...inputs.values()], production_overlay: [...sparse.production_delta_paths, overlays[0]],
    tests: 5, full_G: false }, null, 2));
  console.log(JSON.stringify({ candidate, inputs: inputs.size, available }));
} else {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'inputs.json')));
  const drift = () => manifest.inputs.filter(entry => !fs.readFileSync(entry.original).equals(fs.readFileSync(entry.copy))
    || String(fs.statSync(entry.original, { bigint: true }).mtimeNs) !== entry.source_mtime_ns
    || String(fs.statSync(entry.copy, { bigint: true }).mtimeNs) !== entry.copy_mtime_ns).map(entry => entry.file);
  assert.deepEqual(drift(), []);
  const data = '/private/tmp/pd-w5-interface-successor-' + suffix; assert.equal(fs.existsSync(data), false);
  fs.mkdirSync(data);
  const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin:/usr/sbin:/sbin`, TZ: 'UTC', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1',
    PILOTDECK_TELEMETRY_DISABLED: '1', HOME: path.join(data, 'home'), PILOT_HOME: path.join(data, 'pilot-home'), TMPDIR: path.join(data, 'tmp'),
    W5_ARTIFACT_ROOT: path.join(data, 'native'), W6_ARTIFACT_ROOT: path.join(data, 'root') };
  for (const key of ['HOME', 'PILOT_HOME', 'TMPDIR', 'W5_ARTIFACT_ROOT', 'W6_ARTIFACT_ROOT']) fs.mkdirSync(env[key]);
  const roots = [...manifest.production_overlay, testFile];
  const types = `import ts from 'typescript';const c=ts.readConfigFile('tsconfig.json',ts.sys.readFile);if(c.error)throw c.error;const o=ts.parseJsonConfigFileContent(c.config,ts.sys,process.cwd());const p=ts.createProgram(${JSON.stringify(roots)},{...o.options,noEmit:true,incremental:false});const d=ts.getPreEmitDiagnostics(p);console.log(ts.formatDiagnosticsWithColorAndContext(d,{getCanonicalFileName:x=>x,getCurrentDirectory:()=>process.cwd(),getNewLine:()=>String.fromCharCode(10)}));console.log(JSON.stringify({diagnostics:d.length,sourceFiles:p.getSourceFiles().length}));process.exitCode=d.length?1:0;`;
  const jobs = [{ id: 'author-interfaces', args: ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', testFile], expected: 5 },
    { id: 'types', args: ['--input-type=module', '-e', types] }];
  const results = [];
  for (const job of jobs) {
    gate(); const start = Date.now();
    const child = spawnSync('/usr/bin/caffeinate', ['-i', '-s', node, ...job.args], { cwd: candidate, env,
      timeout: 45000, encoding: 'utf8', maxBuffer: 8 * 1024 ** 2 });
    fs.writeFileSync(path.join(root, job.id + '.log'), (child.stdout ?? '') + (child.stderr ?? ''));
    const pass = Number(child.stdout?.match(/^# pass (\d+)$/m)?.[1] ?? 0);
    const result = { id: job.id, exit: child.status, signal: child.signal, error: child.error?.message ?? null,
      argv: job.args, started: start, finished: Date.now(), pass, expected: job.expected,
      ok: child.status === 0 && !child.signal && !child.error && (job.expected === undefined || pass === job.expected) };
    results.push(result); console.log(JSON.stringify(result));
  }
  const receipt = { candidate, results, drift: drift(), no_competing_runner: true, behavior_runs: 1, type_runs: 1,
    full_graph_accepted: false, independent_acceptance: false, whole_clause_pass: false, parent_acceptance: 0 };
  fs.writeFileSync(path.join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
  process.exitCode = results.every(result => result.ok) && !receipt.drift.length ? 0 : 1;
}
