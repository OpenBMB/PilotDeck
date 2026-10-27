import assert from 'node:assert/strict';
import fs from './W5-archive-inputs-20261026.mjs';
import path from 'node:path';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';
const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const native = process.argv.includes('--native-fallback');
const drain = process.argv.includes('--drain');
const refusal = process.argv.includes('--preacquisition');
const agentloop = process.argv.includes('--agentloop');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/' +
  (agentloop ? 'standalone-producer-agentloop-20261026' : refusal ? 'producer-preacquisition-refusal-20261026' : drain ? 'native-fallback-drain-successor-20261026-b' : native ? 'native-fallback-owner-20261026' : 'w6-receiver-independent-20261026');
const basePath = native || drain || refusal || agentloop
  ? '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/producer-interfaces-successor-20261026-b/inputs.json'
  : '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/producer-receiver-f-20261026/inputs.json';
const base = JSON.parse(fs.readFileSync(basePath)), candidate = path.join(root, 'PilotDeck');
const extra = 'tests/nonfrontend-conformance/W5-native-fallback-owner-20261026.spec.ts';
const drainFile = 'tests/nonfrontend-conformance/W5-standalone-apply-drain-3320.spec.ts';
const refusalFile = 'tests/nonfrontend-conformance/W5-producer-preacquisition-refusal-20261026.spec.ts';
const agentloopFile = 'tests/nonfrontend-conformance/W5-standalone-producer-agentloop-20261026.spec.ts';
const originalAgentloopFile = 'tests/nonfrontend-conformance/W5-ao-apply-actual-agentloop-20261026.spec.ts';
const originalDrain = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-standalone-3320-b/' + drainFile;
const gate = () => { const disk = fs.statfsSync(path.dirname(root), { bigint: true });
  const free = disk.bavail * disk.bsize; assert.ok(free >= 10n * 1024n ** 3n); return String(free); };
if (!process.argv.includes('--run')) {
  const available = gate(); assert.equal(fs.existsSync(root), false);
  const inputs = [];
  function copy(file, original) {
    const target = path.join(candidate, file), stat = fs.statSync(original, { bigint: true });
    fs.mkdirSync(path.dirname(target), { recursive: true }); fs.copyFileSync(original, target, fs.constants.COPYFILE_FICLONE);
    inputs.push({ file, original, copy: target, bytes: Number(stat.size), source_mtime_ns: String(stat.mtimeNs),
      copy_mtime_ns: String(fs.statSync(target, { bigint: true }).mtimeNs) });
  }
  for (const entry of base.inputs) copy(entry.file, entry.copy);
  if (native) copy(extra, path.join(workspace, extra));
  if (refusal) copy(refusalFile, path.join(workspace, refusalFile));
  if (agentloop) {
    const original = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/ao-standalone-apply-actual-agentloop-20261026/candidate/' + originalAgentloopFile;
    assert.ok(fs.readFileSync(original).equals(fs.readFileSync(path.join(workspace, originalAgentloopFile))));
    copy(originalAgentloopFile, original);
    copy(agentloopFile, path.join(workspace, agentloopFile));
  }
  if (drain) {
    assert.ok(fs.readFileSync(path.join(workspace, drainFile)).equals(fs.readFileSync(originalDrain)));
    copy(drainFile, originalDrain);
  }
  for (const [file, target] of Object.entries(base.dependencies)) {
    fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true }); fs.symlinkSync(target, path.join(candidate, file));
  }
  fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ candidate, basePath, dependencies: base.dependencies, inputs,
    available, W6_production_independent_review: !native && !drain && !refusal && !agentloop, W5_domain_independent_review: false }, null, 2));
  console.log(JSON.stringify({ candidate, inputs: inputs.length, available }));
} else {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'inputs.json')));
  const drift = () => manifest.inputs.filter(entry => !fs.readFileSync(entry.original).equals(fs.readFileSync(entry.copy))
    || String(fs.statSync(entry.original, { bigint: true }).mtimeNs) !== entry.source_mtime_ns
    || String(fs.statSync(entry.copy, { bigint: true }).mtimeNs) !== entry.copy_mtime_ns).map(entry => entry.file);
  assert.deepEqual(drift(), []);
  const data = '/private/tmp/pd-w5-' + (agentloop ? 'standalone-producer-agentloop' : refusal ? 'producer-preacquisition' : drain ? 'native-fallback-drain' : native ? 'native-fallback-owner' : 'w6-receiver-review');
  assert.equal(fs.existsSync(data), false); fs.mkdirSync(data);
  const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
  const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin:/usr/sbin:/sbin`, TZ: 'UTC', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1',
    PILOTDECK_TELEMETRY_DISABLED: '1', HOME: path.join(data, 'home'), PILOT_HOME: path.join(data, 'pilot-home'), TMPDIR: path.join(data, 'tmp'),
    W5_ARTIFACT_ROOT: path.join(data, 'native'), W6_ARTIFACT_ROOT: path.join(data, 'root') };
  for (const key of ['HOME', 'PILOT_HOME', 'TMPDIR', 'W5_ARTIFACT_ROOT', 'W6_ARTIFACT_ROOT']) fs.mkdirSync(env[key]);
  if (agentloop) env.W5_AO_STANDALONE = '1';
  const jobs = agentloop ? [{ id: 'original-public-standalone', file: originalAgentloopFile, expected: 1 },
    { id: 'supplied-producer-public-standalone', file: agentloopFile, expected: 1 }, { id: 'agentloop-types', types: true }]
    : refusal ? [{ id: 'preacquisition-refusal', file: refusalFile, expected: 1 }, { id: 'refusal-types', types: true }] : drain ? [{ id: 'original-native-fallback-drain', file: drainFile, expected: 2 }] : native ? [{ id: 'native-fallback-owner', file: extra, expected: 1 }] : [
    { id: 'receiver-original', file: 'tests/nonfrontend-conformance/W6-producer-metadata-receiver-20261026.spec.ts', expected: 5 },
    { id: 'native-ownership-original', file: 'tests/nonfrontend-conformance/W6-producer-owner-generation-20261026.spec.ts', expected: 1 },
  ];
  const results = [];
  for (const job of jobs) {
    gate(); const start = Date.now();
    const typeRoots = agentloop ? [agentloopFile] : [refusalFile];
    const types = `import ts from 'typescript';const c=ts.readConfigFile('tsconfig.json',ts.sys.readFile);const o=ts.parseJsonConfigFileContent(c.config,ts.sys,process.cwd());const p=ts.createProgram(${JSON.stringify(typeRoots)},{...o.options,noEmit:true,incremental:false});const d=ts.getPreEmitDiagnostics(p);console.log(ts.formatDiagnosticsWithColorAndContext(d,{getCanonicalFileName:x=>x,getCurrentDirectory:()=>process.cwd(),getNewLine:()=>String.fromCharCode(10)}));console.log(JSON.stringify({diagnostics:d.length,sourceFiles:p.getSourceFiles().length}));process.exitCode=d.length?1:0;`;
    const argv = job.types ? ['--input-type=module', '-e', types] : ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', job.file];
    const child = spawnSync('/usr/bin/caffeinate', ['-i', '-s', node, ...argv], { cwd: candidate, env, timeout: 45000,
      encoding: 'utf8', maxBuffer: 8 * 1024 ** 2 });
    fs.writeFileSync(path.join(root, job.id + '.log'), (child.stdout ?? '') + (child.stderr ?? ''));
    const pass = Number(child.stdout?.match(/^# pass (\d+)$/m)?.[1] ?? 0);
    const result = { id: job.id, argv, started: start, finished: Date.now(), exit: child.status, signal: child.signal,
      error: child.error?.message ?? null, pass, expected: job.expected, ok: child.status === 0 && !child.signal && !child.error && (job.types || pass === job.expected) };
    results.push(result); console.log(JSON.stringify(result));
  }
  const receipt = { candidate, results, drift: drift(), W6_production_independent_review: !native && !drain && !refusal && !agentloop, W5_domain_independent_review: false,
    original_requires_red_preserved: true, whole_clause_pass: false, parent_acceptance: 0 };
  fs.writeFileSync(path.join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
  process.exitCode = results.every(result => result.ok) && !receipt.drift.length ? 0 : 1;
}
