import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

test('W4 native standalone permits two same-project missing-cycle admissions without metadata authority conflict', async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'repeat-')), projectKey = join(home, 'project');
  await mkdir(projectKey);
  const control = createStandaloneAlwaysOnControl({ pilotHome: home, sessionOverrides: new SessionConfigOverrides(),
    agentGateway: { async *submitTurn() { assert.fail('No missing-cycle turn'); }, async abortTurn() { assert.fail('No abort'); }, async closeSession() { assert.fail('No close'); } } });
  try {
    for (let index = 0; index < 2; index++) {
      const result = await control.applyCycle({ projectKey, projectName: 'repeat', workCycleId: 'missing' });
      assert.equal(result.error?.code, 'cycle_not_found');
    }
    control.getModuleAssemblySnapshot();
  } finally { await control.stop(); }
});
