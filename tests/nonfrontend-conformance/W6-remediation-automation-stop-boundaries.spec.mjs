import assert from 'node:assert/strict';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../dist/src/cli/ProjectAutomationBundle.js';

function fixture(stop) {
  const provider = {
    getTools: () => [],
    bindAgentGateway() {},
    async start() {},
    stop,
  };
  const bundle = new ProjectAutomationBundle({
    config: { cron: {} },
    pilotHome: process.env.W6_ARTIFACT_ROOT,
    createCronManager: () => provider,
    createStandaloneAlwaysOnControl: () => ({}),
  });
  bundle.attach({ agentGateway: {}, updateSubsystems() {} });
  return bundle;
}

test('concurrent automation stop shares one admitted provider cleanup', async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let calls = 0;
  const bundle = fixture(async () => { calls++; await gate; });
  await bundle.start();
  const first = bundle.stop();
  const second = bundle.stop();
  try {
    assert.equal(calls, 1);
  } finally {
    release();
    await Promise.allSettled([first, second]);
  }
});

test('failed automation cleanup cannot become a successful later stop', async () => {
  const original = new Error('provider remains owned');
  let owned = true;
  let calls = 0;
  const bundle = fixture(async () => { calls++; if (owned) throw original; });
  await bundle.start();
  await assert.rejects(bundle.stop(), error => error === original);
  try {
    await assert.rejects(bundle.stop(), error => error === original);
  } finally {
    owned = false;
    await assert.rejects(bundle.stop(), error => error === original);
    assert.equal(calls, 1);
  }
});

