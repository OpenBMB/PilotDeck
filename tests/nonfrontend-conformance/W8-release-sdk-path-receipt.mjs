import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const phase = process.argv[2];
assert.ok(['red', 'fixed'].includes(phase));
const root = `/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/release-sdk-path-20261025-${phase}`;
assert.equal(existsSync(root), false);
const candidate = join(root, 'PilotDeck');
const files = ['detect-release.mjs', 'release-version.mjs', 'catch-logging.cjs'].map(file => `apps/desktop/scripts/${file}`);
files.push('tests/nonfrontend-conformance/W8-release-sdk-path-receipt.mjs');
for (const file of files) {
  mkdirSync(dirname(join(candidate, file)), { recursive: true });
  cpSync(join(source, file), join(candidate, file));
}
const executable = '/Users/a1/.nvm/versions/node/v25.5.0/bin/node';
const argv = ['--experimental-vm-modules', '--input-type=module', '-e', `
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const version = await import('./apps/desktop/scripts/release-version.mjs');
const text = readFileSync('./apps/desktop/scripts/detect-release.mjs', 'utf8');
const results = [];
for (const [changed, expected] of [['packages/sdk/src/client.ts', true], ['src/cli/pilotdeck.ts', true], ['docs/guide.md', false]]) {
  let output = '', diffArgs;
  const context = vm.createContext({ process: { env: { PILOTDECK_RELEASE_DATE: '2026-10-25' }, stdout: { write(value) { output += value; } } }, Date });
  const module = new vm.SourceTextModule(text, { context });
  await module.link(async specifier => {
    let exports;
    if (specifier === 'node:child_process') exports = { execFileSync(command, args) {
      assert.equal(command, 'git');
      if (args[0] === 'tag') return 'v2026.10.24\\n';
      if (args[0] === 'rev-parse') return 'fixture-source-identity\\n';
      assert.equal(args[0], 'diff'); diffArgs = args;
      const paths = args.slice(args.indexOf('--') + 1);
      return paths.some(path => changed === path || changed.startsWith(path + '/')) ? changed + '\\n' : '';
    } };
    else if (specifier === 'node:fs') exports = { appendFileSync() { throw Error('No output file configured'); } };
    else if (specifier === './catch-logging.cjs') exports = { default() {} };
    else if (specifier === './release-version.mjs') exports = Object.fromEntries(Object.entries(version));
    else throw Error('Unexpected import: ' + specifier);
    return new vm.SyntheticModule(Object.keys(exports), function () { for (const [name, value] of Object.entries(exports)) this.setExport(name, value); }, { context });
  });
  await module.evaluate();
  const actual = Object.fromEntries(output.trim().split('\\n').map(line => line.split('=')));
  results.push({ changed, expected, actual: actual.should_build, diffArgs });
}
console.log(JSON.stringify(results));
assert.equal(results.filter(row => row.actual !== String(row.expected)).length, 0);
`];
const env = { PATH: '/usr/bin:/bin', HOME: root, TZ: 'UTC' };
writeFileSync(join(root, 'inputs.json'), JSON.stringify({ source, candidate, files, executable, argv, env,
  boundary: 'Actual detector module with local Git/FS stubs; real release-version helper. No git command, commit, tag, output-file append or network request.' }, null, 2));
const startedAt = new Date().toISOString();
const result = spawnSync(executable, argv, { cwd: candidate, env, encoding: 'utf8', timeout: 10000 });
writeFileSync(join(root, 'stdout.log'), result.stdout ?? '');
writeFileSync(join(root, 'stderr.log'), result.stderr ?? '');
const receipt = { startedAt, endedAt: new Date().toISOString(), phase, exit: result.status, signal: result.signal, error: result.error?.message ?? null };
writeFileSync(join(root, 'results.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify(receipt)); console.log(result.stdout); console.error(result.stderr);
if (result.status !== (phase === 'red' ? 1 : 0) || result.signal || result.error) process.exitCode = 1;
