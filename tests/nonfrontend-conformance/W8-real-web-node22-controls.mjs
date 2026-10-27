import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { archiveInput } from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
const source = fileURLToPath(new URL('../..', import.meta.url));
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/real-web-node22-20261025-r3';
const candidate = join(root, 'PilotDeck');
if (!existsSync(join(root, 'results.json')) || existsSync(join(root, 'modules-results.json'))) throw new Error('Candidate unavailable or result already exists');
const results = JSON.parse(readFileSync(join(root, 'results.json'), 'utf8'));
if (results.length !== 2 || results.some(result => result.code !== 0 || !result.persisted)) throw new Error('Web receipt did not pass');
const compared = [];
function compare(directory) {
  for (const entry of readdirSync(join(candidate, directory), { withFileTypes: true })) {
    const relative = join(directory, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) compare(relative);
    else {
      if (!existsSync(join(source, relative)) || !readFileSync(join(source, relative)).equals(readFileSync(join(candidate, relative)))) throw new Error(`Source mismatch: ${relative}`);
      compared.push(relative);
    }
  }
}
for (const dir of ['ui/server', 'ui/shared', 'src', 'packages', 'scripts']) compare(dir);
const executable = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const argv = ['node_modules/vitest/vitest.mjs', 'run', 'server/routes/modules.test.js', '--reporter=verbose'];
const env = { PATH: '/usr/bin:/bin', HOME: join(root, 'home'), TMPDIR: join(root, 'tmp'), NODE_ENV: 'test', CI: '1', TZ: 'UTC', TSX_DISABLE_CACHE: '1' };
copyFileSync(fileURLToPath(import.meta.url), join(root, 'modules-runner.mjs'));
writeFileSync(join(root, 'source-comparison.json'), JSON.stringify({ compared, allEqual: true, basis: 'Retained regular source files vs current dedicated worktree; symlinks/dependencies excluded' }, null, 2));
writeFileSync(join(root, 'modules-inputs.json'), JSON.stringify({ executable, argv, env, cwd: archiveInput(resolve(candidate, 'ui')), dependencyBinding: 'Same private links and existing installed SQLite12.11.1 as backend receipt' }, null, 2));
const startedAt = new Date().toISOString();
const run = spawnSync(executable, argv, { cwd: archiveInput(join(candidate, 'ui')), env, encoding: 'utf8', timeout: 60000, maxBuffer: 8 * 1024 ** 2 });
writeFileSync(join(root, 'modules.stdout.log'), run.stdout ?? '');
writeFileSync(join(root, 'modules.stderr.log'), run.stderr ?? '');
const outcome = { startedAt, endedAt: new Date().toISOString(), exit: run.status, signal: run.signal, error: run.error?.message ?? null, comparedRegularFiles: compared.length };
writeFileSync(join(root, 'modules-results.json'), JSON.stringify(outcome, null, 2));
console.log(JSON.stringify(outcome));
console.log(run.stdout);
console.error(run.stderr);
if (run.status !== 0 || run.error || run.signal) process.exitCode = 1;
