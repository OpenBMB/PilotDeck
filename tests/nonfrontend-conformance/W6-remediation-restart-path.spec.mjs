import assert from 'node:assert/strict';
import test from 'node:test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, mkdir, rm, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { resolveRestartCommand, requestSupervisorRestart, getRestartRequestFile,
  isSupervisorRestartEnabled, normalizeUpdateRuntimeError } from '../../ui/server/services/updateRuntime.js';

const run = promisify(execFile);
async function exercise(t, name) {
  const root = await mkdtemp(join(process.env.W6_REMEDIATION_SNAPSHOT, '.w6-restart-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const projectRoot = join(root, name);
  await mkdir(join(projectRoot, 'ui'), { recursive: true });
  for (const dev of [false, true]) {
    const selected = await resolveRestartCommand({ platform: 'darwin', projectRoot,
      env: dev ? { PILOTDECK_RESTART_MODE: 'dev' } : {} });
    assert.equal(selected.command, 'bash'); assert.equal(selected.args[0], '-c');
    // Exercise original Bash syntax but replace both service-launch commands.
    const script = 'sleep() { :; }; npm() { printf "%s\\0" "$PWD" "$@"; }; ' + selected.args[1];
    const { stdout } = await run('/bin/bash', ['-c', script], {
      cwd: root, env: { PATH: '/usr/bin:/bin', W6_PATH_TOKEN: 'expanded-value' }, timeout: 5000,
    });
    assert.deepEqual(stdout.split('\0').slice(0, -1),
      [await realpath(dev ? projectRoot : join(projectRoot, 'ui')), 'run', dev ? 'dev' : 'start:built']);
  }
}

test('POSIX restart preserves normal and spaced project directories in both modes', async t => {
  await exercise(t, 'ordinary project');
});

test('POSIX restart treats dollar expressions and command substitutions as path bytes', async t => {
  await exercise(t, 'literal-$W6_PATH_TOKEN-$(printf rewritten)');
});

test('POSIX restart preserves quotes backslashes backticks and newlines in project paths', async t => {
  await exercise(t, 'quote"and\x27-back\\slash-\x60printf changed\x60-line\nnext');
});

test('Restart request preserves selected marker fields and exact write failure', () => {
  const calls = [], env = { PILOTDECK_RESTART_REQUEST_FILE: '/controlled/restart.json', PILOTDECK_RESTART_MODE: 'dev' };
  assert.equal(requestSupervisorRestart({ env, now: () => new Date('2026-10-23T00:00:00.000Z'),
    mkdir: (...args) => calls.push(['mkdir', ...args]),
    writeFile: (file, text) => calls.push(['write', file, JSON.parse(text)]),
  }), env.PILOTDECK_RESTART_REQUEST_FILE);
  assert.deepEqual(calls, [['mkdir', '/controlled', { recursive: true }],
    ['write', env.PILOTDECK_RESTART_REQUEST_FILE, { requestedAt: '2026-10-23T00:00:00.000Z', mode: 'dev', pid: process.pid }]]);
  const failure = new Error('write');
  assert.throws(() => requestSupervisorRestart({ env, mkdir() {}, writeFile() { throw failure; } }), error => error === failure);
  assert.equal(getRestartRequestFile({ env: {}, pid: 7, tmpdir: () => '/controlled' }), '/controlled/pilotdeck-restart-start-built-7.json');
  assert.equal(isSupervisorRestartEnabled({ ...env, PILOTDECK_RESTART_SUPERVISOR: '1' }), true);
  assert.equal(isSupervisorRestartEnabled({ PILOTDECK_RESTART_SUPERVISOR: '1' }), false);
  assert.match(normalizeUpdateRuntimeError(Object.assign(new Error('missing'), { code: 'ENOENT' })), /PILOTDECK_BASH_PATH/);
});
