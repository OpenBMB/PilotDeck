import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { withPluginRuntimeOperation, getPluginRuntimeOwnership } from '../../ui/server/utils/plugin-runtime-owner.js';
import { createPluginDeletionParticipant } from '../../ui/server/utils/plugin-deletion-participant.js';
import { startPluginServer, stopAllPlugins } from '../../ui/server/utils/plugin-process-manager.js';
import { getPluginsDir, getPluginsConfig } from '../../ui/server/utils/plugin-loader.js';

const root = process.env.W8_PARTICIPANT_ROOT;
const mode = process.argv[2];
assert.ok(root && process.env.PILOT_HOME.startsWith(root) && process.env.HOME.startsWith(root));
const directory = path.join(process.env.PILOT_HOME, 'plugins/demo');
const config = path.join(process.env.PILOT_HOME, 'plugins.json');
fs.mkdirSync(directory, { recursive: true });
fs.writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify({ name: 'demo', displayName: 'Demo', entry: 'index.js' }));
fs.writeFileSync(config, JSON.stringify({ demo: { enabled: true }, other: { enabled: false } }));
fs.writeFileSync(path.join(directory, 'server.mjs'), `import http from 'node:http';import fs from 'node:fs';
const listener=http.createServer((req,res)=>res.end('original-participant'));
listener.listen(0,'127.0.0.1',()=>console.log(JSON.stringify({ready:true,port:listener.address().port})));
process.on('SIGTERM',()=>listener.close(()=>{fs.appendFileSync(${JSON.stringify(path.join(root, 'exits'))},'exit\\n');process.exit(0)}));`);
let port;
let binding;
try {
  assert.equal(fs.realpathSync(getPluginsDir()), fs.realpathSync(path.join(process.env.PILOT_HOME, 'plugins')));
  assert.equal(fs.existsSync(path.join(process.env.HOME, '.pilotdeck/plugins')), false);
  assert.throws(() => createPluginDeletionParticipant('demo', 'outside-operation'), /original admitted operation/);
  await withPluginRuntimeOperation('demo', async () => {
    if (!['no-server', 'replaced-directory'].includes(mode)) {
      port = await startPluginServer('demo', directory, 'server.mjs');
      assert.equal(await (await fetch(`http://127.0.0.1:${port}`)).text(), 'original-participant');
    }
    const participant = createPluginDeletionParticipant('demo', 'original-operation');
    binding = { root: participant.managedRoot, target: participant.pluginPath };
    if (mode === 'replaced-directory') {
      fs.renameSync(directory, directory + '-retired');
      fs.mkdirSync(directory);
      await assert.rejects(participant.stop(), /directory changed/);
      return;
    }
    await participant.stop();
    if (port) await assert.rejects(fetch(`http://127.0.0.1:${port}`, { signal: AbortSignal.timeout(1000) }));
    if (mode === 'partial-config') {
      fs.writeFileSync(config, '{broken');
      assert.throws(() => participant.commit(), SyntaxError);
      assert.equal(fs.existsSync(directory), false);
      assert.throws(() => participant.confirm(), /stage conflicts/);
      return;
    }
    participant.commit();
    const completion = participant.confirm();
    assert.deepEqual(completion, { operationId: 'original-operation', pluginName: 'demo',
      pluginPath: fs.realpathSync(path.dirname(directory)) + '/demo', managedRoot: fs.realpathSync(path.dirname(directory)),
      subprocess: 'stopped', files: 'absent', configuration: 'absent' });
    assert.equal(fs.existsSync(directory), false);
    assert.deepEqual(getPluginsConfig(), { other: { enabled: false } });
    assert.equal(JSON.stringify(completion).includes('token'), false);
    assert.throws(() => participant.release(), /stage conflicts/, 'Local observations cannot replace Gateway reconciliation');
  });
  const retained = true;
  if (retained) await assert.rejects(withPluginRuntimeOperation('other', async () => {}), /completion remains unconfirmed/);
  else await withPluginRuntimeOperation('other', async () => {});
  await stopAllPlugins();
  assert.equal(getPluginRuntimeOwnership().state, retained ? 'result_unknown' : 'unclaimed');
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(path.join(process.env.HOME, '.pilotdeck/plugin-runtime-owner.sqlite'));
  const row = db.prepare('SELECT value FROM owner WHERE id=1').get();
  db.close();
  assert.equal(Boolean(row), retained);
  if (retained) assert.equal(JSON.parse(row.value).deletion.operationId, 'original-operation');
  if (port) assert.equal(fs.readFileSync(path.join(root, 'exits'), 'utf8').trim().split('\n').length, 1);
  console.log('W8_PARTICIPANT ' + JSON.stringify({ mode, binding, retained, optionalServer: Boolean(port),
    actualGatewayPermit: false, realDeletionCoverage: false }));
} finally {
  await stopAllPlugins();
}
