import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createNodeExecutionWorldBundle } from '../../src/tool/execution-world/ExecutionWorldBundle.js';

assert.equal(process.platform, 'linux');
const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const quote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";
type Identity = { pid: number; start: string; group: number; state: string };
function identity(pid: number): Identity | undefined {
  try {
    const stat = readFileSync('/proc/' + pid + '/stat', 'utf8');
    const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
    return { pid, state: fields[0], group: Number(fields[2]), start: fields[19] };
  } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return; throw error; }
}
const sameLive = (owned: Identity) => {
  const current = identity(owned.pid);
  return current?.start === owned.start && current.state !== 'Z';
};

test('W5 2650 Linux native task owner disposal drains owned descendant after successful leader exit', async () => {
  const home = await mkdtemp(join(root!, 'task-descendant-')), projectRoot = join(home, 'project'); await mkdir(projectRoot);
  const marker = join(home, 'owned-descendant.json');
  const childScript = `const fs=require('node:fs');const s=fs.readFileSync('/proc/self/stat','utf8');const f=s.slice(s.lastIndexOf(')')+2).split(' ');fs.writeFileSync(${JSON.stringify(marker)},JSON.stringify({pid:process.pid,state:f[0],group:Number(f[2]),start:f[19]}));process.send('ready');process.disconnect();setInterval(()=>{},1000);setTimeout(()=>process.exit(0),6000);`;
  const leaderScript = `const cp=require('node:child_process');const c=cp.spawn(process.execPath,['-e',${JSON.stringify(childScript)}],{stdio:['ignore','ignore','ignore','ipc']});c.once('message',()=>process.exit(0));`;
  const world = createNodeExecutionWorldBundle({ projectRoot, projectId: projectRoot, sandboxMode: 'danger-full-access' });
  let owned: Identity | undefined, observations: Record<string, unknown> | undefined;
  try {
    const started = await world.backgroundTasks.start({ command: 'exec ' + quote(process.execPath) + ' -e ' + quote(leaderScript),
      cwd: projectRoot, sessionId: 'descendant-session', agentId: 'descendant-owner' });
    const result = await world.backgroundTasks.wait(started.taskId);
    owned = JSON.parse(await readFile(marker, 'utf8')) as Identity;
    assert.equal(result?.task.status, 'completed'); assert.equal(result?.task.exitCode, 0);
    assert.equal(owned.group, started.pid); assert.notEqual(owned.pid, started.pid);
    assert.equal(identity(started.pid!)?.state === 'Z' || identity(started.pid!) === undefined, true);
    assert.equal(sameLive(owned), true, 'Fixture must retain its own descendant after leader exit');
    await world.backgroundTasks.stop(started.taskId, { graceMs: 30 });
    const afterPublicStop = sameLive(owned);
    await world.dispose();
    const afterOwnerDispose = sameLive(owned);
    const snapshot = JSON.parse(await readFile(join(projectRoot, '.pilotdeck/background-tasks/state.json'), 'utf8'));
    observations = { leader: started.pid, descendant: owned, afterPublicStop, afterOwnerDispose,
      persistedStatus: snapshot.tasks[0].task.status };
    console.log('W5_2650_OBSERVATIONS ' + JSON.stringify(observations));
  } finally {
    await world.dispose();
    if (!owned) {
      try { owned = JSON.parse(await readFile(marker, 'utf8')) as Identity; } catch {}
    }
    if (owned && sameLive(owned)) process.kill(owned.pid, 'SIGKILL');
    if (owned) {
      const deadline = Date.now() + 1000;
      while (sameLive(owned) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 10));
      assert.equal(sameLive(owned), false, 'Owned fixture descendant must be cleaned before returning');
      console.log('W5_2650_OWNED_CLEANUP ' + JSON.stringify({ pid: owned.pid, start: owned.start, live: false }));
    }
  }
  assert.equal(observations?.afterOwnerDispose, false, 'Owner dispose returned while its native task descendant remained live');
});
