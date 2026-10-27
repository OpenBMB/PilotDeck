import { copyFileSync, mkdirSync, readdirSync, readFileSync, realpathSync, statfsSync, symlinkSync, writeFileSync } from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const authorRoot = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W1/remediation/tool-catalog-snapshot-0655';
const author = join(authorRoot, 'successor/candidate');
const red = join(authorRoot, 'red/candidate');
const retained = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/stable-successor-20261025-r3/PilotDeck';
const output = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/review-W1-catalog-0725';
const candidate = join(output, 'candidate');
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const available = () => { const d = statfsSync(author); const bytes = d.bavail * d.bsize;
  if (bytes < 10 * 1024 ** 3) throw new Error('Less than 10 GiB free'); return bytes; };
const freeBytesBeforeCopy = available();
function files(root, prefix = '') {
  return readdirSync(join(root, prefix), { withFileTypes: true }).flatMap(entry => {
    const name = join(prefix, entry.name);
    if (entry.isSymbolicLink()) { if (name !== 'node_modules') throw new Error('Unexpected source link: ' + name); return []; }
    if (entry.isDirectory()) return files(root, name);
    if (!entry.isFile()) throw new Error('Unexpected source type: ' + name);
    return [name];
  }).sort();
}
const names = files(author);
const reds = files(red);
if (JSON.stringify(names) !== JSON.stringify(reds)) throw new Error('Red/successor inventory mismatch');
const changed = names.filter(file => !readFileSync(join(author, file)).equals(readFileSync(join(red, file))));
if (JSON.stringify(changed) !== JSON.stringify(['src/composition/runtimePorts.ts'])) throw new Error('Unexpected production delta');
const regression = 'tests/nonfrontend-conformance/W6-http-tool-catalog-admission.spec.mjs';
const original = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/http-tool-catalog-admission-fixture2-red-20261025/PilotDeck';
if (!readFileSync(join(author, regression)).equals(readFileSync(join(original, regression)))) throw new Error('Regression differs from corrected W6 fixture');
mkdirSync(output);
mkdirSync(candidate);
for (const file of names) {
  mkdirSync(dirname(join(candidate, file)), { recursive: true });
  copyFileSync(join(author, file), join(candidate, file));
  if (!readFileSync(join(candidate, file)).equals(readFileSync(join(author, file)))) throw new Error('Copy differs: ' + file);
}
symlinkSync(join(retained, 'node_modules'), join(candidate, 'node_modules'));
mkdirSync(join(output, 'tmp'));
const require = createRequire(join(candidate, 'package.json'));
const resolutions = Object.fromEntries(['tsx', 'typescript', 'yaml', 'edgeclaw-memory-core'].map(name => [name, realpathSync(require.resolve(name))]));
for (const resolution of Object.values(resolutions)) if (!resolution.startsWith(retained + '/')) throw new Error('Dependency outside retained r3');
const authorRuns = JSON.parse(readFileSync(join(authorRoot, 'successor/run.json'), 'utf8')).runs;
const env = { PATH: '/opt/homebrew/bin:/usr/bin:/bin', HOME: '/Users/a1', CI: '1', NODE_ENV: 'test', TZ: 'UTC',
  TSX_DISABLE_CACHE: '1', TMPDIR: join(output, 'tmp') };
writeFileSync(join(output, 'inputs.json'), JSON.stringify({ author, red, candidate, retained, command: node, cwd: candidate, env,
  files: names, sourceCount: names.length, changed, copiedBytesEqual: true, correctedW6FixtureEqual: true,
  resolutions, freeBytesBeforeCopy, processes: authorRuns.map(({ name, args }) => ({ name, args })),
  history: 'Author dependencies remain mutable/unbound. This is a new retained-r3 run, not historical reconstruction; not standalone.' }, null, 2));
const results = [];
for (const entry of authorRuns) {
  const freeBytes = available();
  const startedAt = new Date().toISOString();
  const run = spawnSync(node, entry.args, { cwd: candidate, env, encoding: 'utf8', timeout: 60000, maxBuffer: 4 * 1024 ** 2 });
  writeFileSync(join(output, entry.name + '.stdout.log'), run.stdout ?? '');
  writeFileSync(join(output, entry.name + '.stderr.log'), run.stderr ?? '');
  results.push({ name: entry.name, freeBytes, startedAt, endedAt: new Date().toISOString(), exit: run.status,
    signal: run.signal, error: run.error?.message ?? null, summary: (run.stdout ?? '').split('\n').filter(line => /^# (tests|pass|fail|cancelled|skipped)/.test(line)) });
  console.log(entry.name, run.status, results.at(-1).summary);
  if (run.status !== 0) { console.log(run.stdout); console.error(run.stderr); }
}
writeFileSync(join(output, 'results.json'), JSON.stringify(results, null, 2));
process.exitCode = results.some(result => result.exit !== 0) ? 1 : 0;
