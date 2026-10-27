import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SopStateStore } from '../../src/sop/staffdeck/SopStateStore.js';

test('W5 1740 original native SOP wait guards preserve bytes and cold duplicate retains original receipt', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-sop-resume-'));
  try {
    const bundle = { sops: [{ id: 'sop', version: 'pinned', content: { nodes: [{ node_id: 'approval', assignee_user_id: 'approver' }] } }] };
    const store = new SopStateStore(root);
    await store.loadOrCreate('session', bundle, 'sop');
    await store.replace('session', bundle, { status: 'handoff', active_skill_id: 'sop', active_step_id: 'approval' });
    const snapshot = (await store.status('session'))!;
    assert.equal(snapshot.approval?.nodeId, 'approval'); assert.equal(snapshot.approval?.version, 'pinned');
    const authority = { tenantId: 'tenant', sessionId: 'session', subject: { tenantId: 'tenant', userId: 'approver', source: 'web' as const, role: 'member' as const, disabled: false } };
    const input = { sessionId: 'session', requestId: 'original', waitId: snapshot.wait!.id,
      source: 'human' as const, expectedRevision: snapshot.revision, message: 'Approved', slotUpdates: { original: true }, authority };
    const file = join(root, Buffer.from('session').toString('base64url') + '.json');
    const before = await readFile(file, 'utf8'), mtime = (await stat(file)).mtimeMs;
    const cold = new SopStateStore(root);
    for (const [changes, code] of [
      [{ waitId: 'foreign-wait' }, 'SOP_WAIT_STALE'],
      [{ expectedRevision: snapshot.revision - 1 }, 'SOP_REVISION_CONFLICT'],
      [{ source: 'external_task' }, 'SOP_RESUME_SOURCE_INVALID'],
      [{ authority: undefined }, 'SOP_APPROVAL_AUTH_REQUIRED'],
    ] as const) {
      await assert.rejects(cold.resume({ ...input, ...changes } as typeof input), { code });
      assert.equal(await readFile(file, 'utf8'), before); assert.equal((await stat(file)).mtimeMs, mtime);
    }
    await assert.rejects(cold.resume({ ...input, authority: { ...authority, subject: { ...authority.subject, userId: 'other' } } }));
    assert.equal(await readFile(file, 'utf8'), before);
    const receipt = await cold.resume(input); assert.equal(receipt.accepted, true); assert.equal(receipt.duplicate, false);
    assert.equal(receipt.revision, snapshot.revision + 1); assert.equal((await cold.status('session'))?.wait, undefined);
    const committed = await readFile(file, 'utf8'), committedMtime = (await stat(file)).mtimeMs;
    const reloaded = new SopStateStore(root), duplicate = await reloaded.resume(input);
    assert.deepEqual(duplicate, { ...receipt, duplicate: true });
    for (const changes of [{ message: 'different' }, { waitId: 'different' }, { slotUpdates: { original: false } }, { expectedRevision: receipt.revision }]) {
      await assert.rejects(reloaded.resume({ ...input, ...changes }), { code: 'SOP_RESUME_REQUEST_CONFLICT' });
    }
    assert.deepEqual(await reloaded.modelContext('session'), { sopId: 'sop', stepId: 'approval', assigneeUserId: 'approver' });
    assert.equal(await readFile(file, 'utf8'), committed); assert.equal((await stat(file)).mtimeMs, committedMtime);
  } finally { await rm(root, { recursive: true, force: true }); }
});
