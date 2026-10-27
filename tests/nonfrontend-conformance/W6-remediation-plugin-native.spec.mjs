import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { startPluginServer, stopPluginServer, isPluginRunning, getPluginPort } from '../../ui/server/utils/plugin-process-manager.js';

test('controlled native plugin starts after oversized logs and drains before same-name restart', async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'plugin-native-'));
  const name = 'W6-controlled-native-plugin';
  await writeFile(join(root, 'server.mjs'), `import {createServer} from 'node:http';
const server=createServer((_req,res)=>res.end(JSON.stringify({pid:process.pid})));
server.listen(0,'127.0.0.1',()=>{
  process.stdout.write('x'.repeat(256*1024)+'\\n');
  process.stdout.write('{"ready":true,');
  setImmediate(()=>process.stdout.write('"port":'+server.address().port+'}\\n'));
});
process.on('SIGTERM',()=>server.close(()=>process.exit(0)));
`);
  const pids = [];
  try {
    for (let generation = 0; generation < 2; generation++) {
      const starting = startPluginServer(name, root, 'server.mjs');
      assert.equal(startPluginServer(name, root, 'server.mjs'), starting);
      const port = await starting;
      assert.equal(getPluginPort(name), port);
      const response = await fetch(`http://127.0.0.1:${port}`);
      assert.equal(response.status, 200);
      const {pid} = await response.json(); pids.push(pid);
      assert.ok(Number.isSafeInteger(pid));
      const stopping = stopPluginServer(name);
      assert.equal(stopPluginServer(name), stopping);
      await stopping;
      assert.equal(isPluginRunning(name), false);
      assert.equal(getPluginPort(name), null);
      assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
    }
    assert.notEqual(pids[0], pids[1]);
  } finally { await stopPluginServer(name); await rm(root, {recursive:true, force:true}); }
});
