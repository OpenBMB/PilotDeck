import ts from 'typescript';
import { statfsSync, existsSync, mkdirSync, readFileSync, writeFileSync, symlinkSync, appendFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve, extname, relative } from 'node:path';
import { spawnSync } from 'node:child_process';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const [id, pattern, ...tests] = process.argv.slice(2);
if (!/^(?:a2a|acp|automation|http|gateway|telemetry|sdk|public|cli|web|desktop)-[a-z0-9-]+$/.test(id ?? '') || !pattern || !tests.length) throw new Error('Unique id, exact name pattern and explicit tests required');
const available = () => { const s = statfsSync(artifacts); const bytes = s.bavail * s.bsize;
  if (bytes < 10 * 1024 ** 3) throw new Error('Below 10 GiB; do not start'); return bytes; };
const availableBytesBefore = available(), candidate = join(artifacts, id);
if (existsSync(candidate)) throw new Error('Immutable candidate exists');
const files = new Set(['package.json', 'tsconfig.json']);
let needsSdkProtocol = false;
function visit(file) {
  if (files.has(file)) return;
  files.add(file);
  const source = readFileSync(join(workspace, file), 'utf8');
  const emitted = /\.tsx?$/.test(file) ? ts.transpileModule(source, { fileName: file,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText : source;
  for (const imp of ts.preProcessFile(emitted, true, true).importedFiles) {
    if (!imp.fileName.startsWith('.')) continue;
    const target = resolve(workspace, dirname(file), imp.fileName);
    const choices = [target, target.replace(/\.js$/, '.ts'), target.replace(/\.js$/, '.tsx'), target + '.ts', join(target, 'index.ts')];
    const found = choices.find(path => existsSync(path) && extname(path));
    if (!found && (id.startsWith('sdk-') || id.startsWith('cli-query-')) && relative(workspace, target).startsWith('packages/sdk/generated/tool-protocol/')) {
      const name = relative(resolve(workspace, 'packages/sdk/generated/tool-protocol'), target).replace(/\.js$/, '.ts');
      if (!['errors.ts', 'resultFields.ts', 'projectedResult.ts'].includes(name)) throw new Error('Unexpected SDK generated dependency: ' + name);
      needsSdkProtocol = true;
      visit('src/tool/protocol/' + name);
      continue;
    }
    if (!found) throw new Error('Unresolved local runtime import: ' + file + ' -> ' + imp.fileName);
    const rel = relative(workspace, found);
    if (rel.startsWith('../')) throw new Error('Import outside workspace: ' + rel);
    if (/\.(?:[cm]?js|tsx?)$/.test(rel)) visit(rel); else files.add(rel);
  }
}
tests.forEach(visit);
const nativeSdkChain = files.has('tests/sdk/E-phase2-chain-fixture.ts') || files.has('tests/sdk/E-phase2-tool-query-chain.spec.ts');
if (nativeSdkChain) visit('src/cli/pilotdeck-agent-loop-sidecar.ts');
if (id.startsWith('sdk-public-installed-')) {
  const include = dir => {
    for (const entry of readdirSync(join(workspace, dir), { withFileTypes: true })) {
      const file = join(dir, entry.name);
      if (entry.isDirectory()) include(file);
      else if (file.endsWith('.ts') || file.endsWith('.mjs')) visit(file);
      else files.add(file);
    }
  };
  include('packages/sdk/src');
  include('packages/sdk/examples');
  files.add('packages/sdk/package.json');
  files.add('packages/sdk/tsconfig.json');
  files.add('packages/sdk/README.md');
  visit('packages/sdk/scripts/generate-tool-protocol.mjs');
  visit('src/cli/pilotdeck-agent-loop-sidecar.ts');
}
if (id.startsWith('http-session-') || id.startsWith('cli-native-tool-barriers-')) visit('src/cli/pilotdeck-agent-loop-sidecar.ts');
if (id.startsWith('cli-recovery-native-')) visit('src/cli/pilotdeck-agent-loop-sidecar.ts');
if (id.startsWith('gateway-native-question-')) visit('src/cli/pilotdeck-agent-loop-sidecar.ts');
if (id.startsWith('gateway-question-cancel-')) visit('src/cli/pilotdeck-agent-loop-sidecar.ts');
if (id.startsWith('gateway-host-observation-')) visit('src/cli/pilotdeck-agent-loop-sidecar.ts');
if (id.startsWith('acp-native-observation-')) visit('src/cli/pilotdeck-agent-loop-sidecar.ts');
if (id.startsWith('a2a-native-')) visit('src/cli/pilotdeck-agent-loop-sidecar.ts');
if (id.startsWith('http-unknown-map-')) files.add('src/agent/modules/transport/agentLoopSidecarClient.ts');
if (id.startsWith('web-http-')) files.add('ui/server/index.js');
if (id.startsWith('web-profile-')) {
  files.add('ui/server/routes/modules.js');
  files.add('ui/server/knowledge-request-outcome.js');
}
if (needsSdkProtocol) {
  files.add('packages/sdk/package.json');
  visit('packages/sdk/scripts/generate-tool-protocol.mjs');
  visit('packages/sdk/src/session-store.ts');
  for (const name of ['errors.ts', 'resultFields.ts', 'projectedResult.ts']) visit('src/tool/protocol/' + name);
}
mkdirSync(candidate);
for (const file of files) { mkdirSync(dirname(join(candidate, file)), { recursive: true }); writeFileSync(join(candidate, file), readFileSync(join(workspace, file))); }
if (id.startsWith('cli-recovery-native-')) {
  available();
  // Emit only this candidate's runtime closure for the original built-child fixture.
  for (const file of files) {
    if (!file.startsWith('src/')) continue;
    const target = join(candidate, 'dist', file.replace(/\.tsx?$/, '.js'));
    mkdirSync(dirname(target), { recursive: true });
    const source = readFileSync(join(candidate, file), 'utf8');
    writeFileSync(target, /\.tsx?$/.test(file) ? ts.transpileModule(source, { fileName: file,
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText : source);
  }
}
symlinkSync(join(workspace, 'node_modules'), join(candidate, 'node_modules'));
mkdirSync(join(candidate, '.owned-tmp')); mkdirSync(join(candidate, '.owned-home'));
let sdkProtocolBuild;
if (needsSdkProtocol) {
  available();
  const result = spawnSync(process.execPath, ['packages/sdk/scripts/generate-tool-protocol.mjs'], {
    cwd: candidate, encoding: 'utf8', timeout: 30000, env: { ...process.env, NODE_OPTIONS: '' },
  });
  sdkProtocolBuild = { command: ['node', 'packages/sdk/scripts/generate-tool-protocol.mjs'], exit: result.status,
    signal: result.signal, output: result.stdout + result.stderr, scope: 'Candidate only;three original W3 protocol sources' };
  writeFileSync(join(candidate, 'sdk-protocol-build.json'), JSON.stringify(sdkProtocolBuild, null, 2));
  if (result.status !== 0) throw new Error('Candidate SDK protocol generation failed: ' + sdkProtocolBuild.output);
}
const manifest = { id, source: workspace, candidate, files: [...files], availableBytesBefore,
  selection: 'Relative runtime imports from TypeScript emitted in memory; no full tree or generated dist',
  comparisons: [...files].map(file => ({ file, current_equal: readFileSync(join(workspace, file)).equals(readFileSync(join(candidate, file))) })) };
writeFileSync(join(candidate, 'candidate.json'), JSON.stringify(manifest, null, 2));
const command = [process.execPath, '--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=' + (id.startsWith('sdk-public-installed-') ? 90000 : 30000), '--test-name-pattern=' + pattern, ...tests];
available(); const startedAt = new Date().toISOString();
const result = spawnSync(command[0], command.slice(1), { cwd: candidate, encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024,
  env: { ...process.env, NODE_OPTIONS: '', TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0',
    TMPDIR: join(candidate, '.owned-tmp'), PILOT_HOME: join(candidate, '.owned-home'),
    W5_ARTIFACT_ROOT: join(candidate, '.owned-tmp'), W6_ARTIFACT_ROOT: join(candidate, '.owned-tmp'),
    ...(nativeSdkChain ? { PILOTDECK_E_SDK_FOLLOWUP_ARTIFACT_DIR: join(candidate, 'native-sdk-evidence'),
      PILOTDECK_E_SDK_CHAIN_ARTIFACT_DIR: join(candidate, 'native-sdk-evidence') } : {}) } });
const receipt = { id, snapshotId: id, candidateFiles: join(candidate, 'candidate.json'), cwd: candidate, command,
  startedAt, finishedAt: new Date().toISOString(), exit: result.status, signal: result.signal, error: result.error?.message,
  ...(sdkProtocolBuild ? { sdkProtocolBuild } : {}),
  profile: `${process.platform}/${process.arch} ${process.version}`, log: join(artifacts, id + '.log') };
writeFileSync(receipt.log, result.stdout + result.stderr); writeFileSync(join(artifacts, id + '.json'), JSON.stringify(receipt, null, 2));
writeFileSync(join(artifacts, id + '-runner.mjs'), readFileSync(new URL(import.meta.url)));
appendFileSync(join(workspace, 'docs/plan/nonfrontend-conformance/W6/remediation/runs.jsonl'), JSON.stringify(receipt) + '\n');
console.log(JSON.stringify(receipt)); console.log((result.stdout + result.stderr).slice(-8000)); process.exitCode = result.status ?? 1;
