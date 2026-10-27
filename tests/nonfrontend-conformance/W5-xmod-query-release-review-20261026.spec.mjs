import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { GatewaySessionHistoryBundle } from '../../src/cli/GatewaySessionHistoryBundle.ts';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.ts';

for (const invalidLayout of [false, true]) test(`W5 exact native query retains primary and cleanup refusals, invalid layout ${invalidLayout}`, async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'query-release-'));
  const projectRoot = join(root, 'project'), pilotHome = join(root, 'home');
  const original = createAgentProjectSessionStorage({ projectRoot, pilotHome: join(root, 'relocated'), sessionId: 'source' });
  const cleanup = new Error('original temporary storage release refused');
  const entered = Promise.withResolvers(), release = Promise.withResolvers();
  let acquired = 0, disposed = 0, queries = 0, settled = false;
  const selected = {
    async fork() { assert.fail('Read-only query cannot fork'); },
    async queryOperation(input) {
      queries++; assert.equal(this, selected); assert.equal(input.chatDir, original.chatDir);
      assert.equal(input.sourceSessionId, 'source'); assert.equal(input.operationId, 'operation');
      throw false;
    },
  };
  const bundle = new GatewaySessionHistoryBundle({ fallbackProjectRoot: projectRoot, pilotHome,
    now: () => new Date(), transactionOwner: { instanceId: 'review', pid: process.pid },
    sessionCatalog: { async list() { return []; } }, sessionForkPort: selected,
    resolveStorage() {
      acquired++;
      return { ...original, ...(invalidLayout ? { fileHistoryDir: join(root, 'wrong-history') } : {}),
        async dispose() { disposed++; entered.resolve(); await release.promise; await original.dispose(); throw cleanup; } };
    } });
  const result = bundle.queryForkOperation({ sessionKey: 'source', operationId: 'operation' })
    .then(() => { settled = true; assert.fail('Primary and release refuse'); }, error => { settled = true; return error; });
  try {
    await entered.promise; assert.equal(settled, false); release.resolve();
    const error = await result;
    assert.ok(error instanceof AggregateError); assert.equal(error.errors.length, 2);
    assert.equal(error.errors[1], cleanup);
    if (invalidLayout) assert.equal(error.errors[0].code, 'fork_unsupported_storage');
    else { assert.equal(error.errors[0], false); assert.equal(error.cause, false); }
    assert.deepEqual({ acquired, disposed, queries }, { acquired: 1, disposed: 1, queries: invalidLayout ? 0 : 1 });
    await writeFile(join(root, 'observations.json'), JSON.stringify({ invalidLayout, acquired, disposed, queries,
      heldRelease: true, originalPrimaryAndCleanup: true }));
  } finally { release.resolve(); await result; }
});
