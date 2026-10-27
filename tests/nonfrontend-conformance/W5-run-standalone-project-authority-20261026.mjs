import assert from 'node:assert/strict';
import fs from './W5-archive-inputs-20261026.mjs';
import path from 'node:path';
import { execFileSync, spawnSync } from './W5-archive-child-process-20261026.mjs';
const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const successor = process.argv.includes('--successor-d');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/standalone-project-authority-20261026-' + (successor ? 'd' : 'c');
const candidate = path.join(root, 'PilotDeck');
const basePath = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/producer-interfaces-successor-20261026-b/inputs.json';
const base = JSON.parse(fs.readFileSync(basePath));
const production = 'src/always-on/runtime/createApplyHandler.ts';
const repeat = 'tests/nonfrontend-conformance/W4-w5-native-repeat-1347.spec.ts';
const authority = 'tests/nonfrontend-conformance/W5-standalone-project-authority-20261026.spec.ts';
const drain = 'tests/nonfrontend-conformance/W5-standalone-apply-drain-3320.spec.ts';
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const gate = () => { const disk = fs.statfsSync(path.dirname(root), { bigint: true }); const free = disk.bavail * disk.bsize;
  assert.ok(free >= 10n * 1024n ** 3n); return String(free); };
if (!process.argv.includes('--run')) {
  const available = gate(); assert.equal(fs.existsSync(root), false); const inputs = new Map();
  function copy(file, original) {
    const target = path.join(candidate, file), stat = fs.statSync(original, { bigint: true });
    fs.mkdirSync(path.dirname(target), { recursive: true }); fs.copyFileSync(original, target, fs.constants.COPYFILE_FICLONE);
    assert.ok(fs.readFileSync(original).equals(fs.readFileSync(target)));
    inputs.set(file, { file, original, copy: target, bytes: Number(stat.size), source_mtime_ns: String(stat.mtimeNs), copy_mtime_ns: String(fs.statSync(target, { bigint: true }).mtimeNs) });
  }
  for (const entry of base.inputs) copy(entry.file, entry.copy);
  for (const file of [production, repeat, authority]) copy(file, path.join(workspace, file));
  const originalDrain = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-standalone-3320-b/' + drain;
  assert.ok(fs.readFileSync(originalDrain).equals(fs.readFileSync(path.join(workspace, drain)))); copy(drain, originalDrain);
  for (const [file, target] of Object.entries(base.dependencies)) { fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true }); fs.symlinkSync(target, path.join(candidate, file)); }
  fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ candidate, basePath, available, inputs: [...inputs.values()], dependencies: base.dependencies,
    production_delta_from_B: [production], production_delivery: base.production_overlay, full_G: false }, null, 2));
  console.log(JSON.stringify({ candidate, inputs: inputs.size, available }));
} else {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'inputs.json')));
  const drift = () => manifest.inputs.filter(entry => !fs.readFileSync(entry.original).equals(fs.readFileSync(entry.copy)) || String(fs.statSync(entry.original, { bigint: true }).mtimeNs) !== entry.source_mtime_ns || String(fs.statSync(entry.copy, { bigint: true }).mtimeNs) !== entry.copy_mtime_ns).map(entry => entry.file);
  assert.deepEqual(drift(), []);
  const processes = execFileSync('/bin/ps', ['-axo', 'pid,ppid,command'], { encoding: 'utf8' }).split('\n').filter(line => /(?:--test|createProgram|W[1-8]-run|W[1-8]-review)/.test(line) && !line.includes('W5-run-standalone-project-authority-20261026.mjs'));
  fs.writeFileSync(path.join(root, 'runner-gate.json'), JSON.stringify({ processes, time: Date.now() }, null, 2)); assert.deepEqual(processes, []);
  const data = '/private/tmp/pd-w5-project-authority-' + (successor ? 'd' : 'c'); assert.equal(fs.existsSync(data), false); fs.mkdirSync(data);
  const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin:/usr/sbin:/sbin`, TZ: 'UTC', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_DISABLED: '1',
    HOME: path.join(data, 'home'), PILOT_HOME: path.join(data, 'pilot-home'), TMPDIR: path.join(data, 'tmp'), W5_ARTIFACT_ROOT: path.join(data, 'native'), W6_ARTIFACT_ROOT: path.join(data, 'root') };
  for (const key of ['HOME', 'PILOT_HOME', 'TMPDIR', 'W5_ARTIFACT_ROOT', 'W6_ARTIFACT_ROOT']) fs.mkdirSync(env[key]);
  const roots = [...base.production_overlay, authority];
  const types = `import ts from 'typescript';const c=ts.readConfigFile('tsconfig.json',ts.sys.readFile);const o=ts.parseJsonConfigFileContent(c.config,ts.sys,process.cwd());const p=ts.createProgram(${JSON.stringify(roots)},{...o.options,noEmit:true,incremental:false});const d=ts.getPreEmitDiagnostics(p);console.log(ts.formatDiagnosticsWithColorAndContext(d,{getCanonicalFileName:x=>x,getCurrentDirectory:()=>process.cwd(),getNewLine:()=>String.fromCharCode(10)}));console.log(JSON.stringify({diagnostics:d.length,sourceFiles:p.getSourceFiles().length}));process.exitCode=d.length?1:0;`;
  const jobs = successor ? [{ id: 'project-authority', file: authority, expected: 2 }, { id: 'types', types: true }] : [{ id: 'unchanged-W4-repeat', file: repeat, expected: 1 }, { id: 'project-authority', file: authority, expected: 2 }, { id: 'unchanged-original-drain', file: drain, expected: 2 }, { id: 'types', types: true }], results = [];
  for (const job of jobs) {
    gate(); const started = Date.now(), argv = job.types ? ['--input-type=module', '-e', types] : ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', job.file];
    const child = spawnSync('/usr/bin/caffeinate', ['-i', '-s', node, ...argv], { cwd: candidate, env, timeout: 45000, encoding: 'utf8', maxBuffer: 8 * 1024 ** 2 });
    fs.writeFileSync(path.join(root, job.id + '.log'), (child.stdout ?? '') + (child.stderr ?? ''));
    const pass = Number(child.stdout?.match(/^# pass (\d+)$/m)?.[1] ?? 0);
    const result = { id: job.id, argv, started, finished: Date.now(), exit: child.status, signal: child.signal, error: child.error?.message ?? null, pass, expected: job.expected,
      ok: child.status === 0 && !child.signal && !child.error && (job.types || pass === job.expected) }; results.push(result); console.log(JSON.stringify(result));
  }
  const receipt = { candidate, results, drift: drift(), W4_original_red_preserved: true, full_G: false, independent_acceptance: false, parent_acceptance: 0, whole_clause_pass: false };
  fs.writeFileSync(path.join(root, 'receipt.json'), JSON.stringify(receipt, null, 2)); process.exitCode = results.every(result => result.ok) && !receipt.drift.length ? 0 : 1;
}
