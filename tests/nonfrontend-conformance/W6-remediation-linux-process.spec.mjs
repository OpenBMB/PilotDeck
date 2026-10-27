import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { listProcesses, spawnManaged, stopProcessTree } from '../../ui/server/utils/processTree.js';

assert.equal(process.platform, 'linux');
const key = Symbol.for('pilotdeck.processScope');
test('Linux original managed process drains a resistant inherited-group orphan without stopping a sibling', async t => {
  console.error('W6_STAGE launch-owned-children');
  const sibling = spawnManaged(process.execPath, ['-e', 'console.log("sibling-ready");setInterval(()=>{},1000)'],
    { stdio: ['ignore', 'pipe', 'pipe'] });
  const siblingReady = once(sibling.stdout, 'data');
  sibling.stderr.on('data', data => console.error(`W6_STAGE sibling-stderr ${String(data).slice(0, 400)}`));
  const orphanScript = 'process.on("SIGTERM",()=>{});console.log(process.pid);setInterval(()=>{},1000)';
  const child = spawnManaged(process.execPath, ['-e',
    `const c=require("node:child_process").spawn(process.execPath,["-e",${JSON.stringify(orphanScript)}],{stdio:["ignore","inherit","inherit"]});c.unref();setTimeout(()=>process.exit(2),300)`],
    { stdio: ['ignore', 'pipe', 'pipe'] });
  child.stderr.on('data', data => console.error(`W6_STAGE child-stderr ${String(data).slice(0, 400)}`));
  const childReady = once(child.stdout, 'data');
  const exited = once(child, 'managed-exit');
  try {
    await siblingReady;
    console.error('W6_STAGE sibling-ready');
    const [data] = await childReady;
    console.error('W6_STAGE child-ready');
    const orphan = Number(String(data).trim()); assert.ok(orphan > 1);
    await exited;
    console.error('W6_STAGE command-exited');
    const before = await listProcesses();
    const identity = before.find(row => row.pid === orphan);
    assert.ok(identity && !identity.zombie);
    assert.ok(before.some(row => row.pid === sibling.pid && !row.zombie));
    await stopProcessTree(child, { graceMs: 50, forceMs: 2500 });
    const after = await listProcesses();
    assert.equal(after.some(row => row.pid === orphan && row.birth === identity.birth && !row.zombie), false);
    assert.ok(after.some(row => row.pid === sibling.pid && !row.zombie));
    assert.equal(existsSync(child[key].directory), false);
    await stopProcessTree(sibling, { graceMs: 50, forceMs: 2500 });
    assert.equal(existsSync(sibling[key].directory), false);
  } finally {
    await stopProcessTree(child, { graceMs: 50, forceMs: 2500 }).catch(() => {});
    await stopProcessTree(sibling, { graceMs: 50, forceMs: 2500 }).catch(() => {});
    for (const item of [child, sibling]) { item.stdout.destroy(); item.stderr.destroy(); item.unref(); }
  }
});
