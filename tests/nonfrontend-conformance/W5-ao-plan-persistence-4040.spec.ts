import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { AlwaysOnRunContextRegistry, type DiscoveryRunContext } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { createAlwaysOnDiscoveryPlanTool } from '../../src/always-on/tool/AlwaysOnDiscoveryPlanTool.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const publishedPlan = (ctx: DiscoveryRunContext) => ctx.plan;

async function fixture() {
  const home = await mkdtemp(join(root!, 'plan-')), projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const native = new DiscoveryPlanStore(paths), registry = new AlwaysOnRunContextRegistry();
  const ctx: DiscoveryRunContext = { kind: 'discovery', sessionKey: 'session', runId: 'run', projectKey,
    paths, startedAt: now, planStore: native, planCallCount: 0 };
  registry.register(ctx);
  const tool = createAlwaysOnDiscoveryPlanTool({ runContexts: registry, now: () => now });
  const content = `# Original plan\n> Always-On Discovery Plan\n> id: plan\n> sourceRunId: run\n> createdAt: ${now.toISOString()}\n> projectRoot: ${projectKey}\n> dedupeKey: original\n\n## Summary\nA focused local change.\n\n## Rationale\nThe local condition requires it.\n\n## Context Signals\n- A local signal exists.\n\n## Proposed Change\nUpdate the local fixture.\n\n## Execution Steps\n1. Update the local fixture.\n\n## Verification\n- Run the focused assertion.\n`;
  const input = { title: 'Original title', summary: 'Original summary', rationale: 'Original rationale', dedupeKey: 'original', content };
  const execute = () => tool.execute(input, { sessionId: 'session' } as never);
  return { paths, native, registry, ctx, input, execute };
}

test('W5 4040 plan Markdown rejection preserves exact reason and permits explicit retry without false success', async () => {
  const f = await fixture(), refusal = new Error('held Markdown refusal');
  const entered = deferred(), release = deferred(); let writes = 0, upserts = 0;
  f.ctx.planStore = { ...f.native, readIndex: f.native.readIndex.bind(f.native), getRecord: f.native.getRecord.bind(f.native),
    readPlanMarkdown: f.native.readPlanMarkdown.bind(f.native), updateStatus: f.native.updateStatus.bind(f.native),
    async writePlanMarkdown(id, body) { writes++; if (writes === 1) { entered.resolve(); await release.promise; throw refusal; } return f.native.writePlanMarkdown(id, body); },
    async upsert(record) { upserts++; return f.native.upsert(record); } };
  const pending = f.execute(); const rejected = assert.rejects(pending, error => error === refusal);
  try {
    await entered.promise; assert.equal(f.ctx.plan, undefined); assert.equal(f.ctx.planCallCount, 1);
    assert.equal(upserts, 0); assert.deepEqual((await f.native.readIndex()).plans, []);
    release.resolve(); await rejected;
    assert.equal(f.ctx.plan, undefined); assert.equal(upserts, 0);
    const result = await f.execute(); assert.equal(result.data?.ok, true);
    assert.equal(writes, 2); assert.equal(upserts, 1); assert.equal(f.ctx.planCallCount, 2);
    assert.equal((await new DiscoveryPlanStore(f.paths).getRecord('plan'))?.title, 'Original title');
  } finally { release.resolve(); await pending.catch(() => undefined); f.registry.unregister('session'); }
});

test('W5 4040 plan index rejection leaves Markdown artifact but no published plan or index record', async () => {
  const f = await fixture(), refusal = new Error('held index refusal');
  const entered = deferred(), release = deferred(); let indexWrites = 0;
  const writeIndex = f.native.writeIndex.bind(f.native);
  f.native.writeIndex = async index => { indexWrites++; if (indexWrites === 1) { entered.resolve(); await release.promise; throw refusal; } await writeIndex(index); };
  const pending = f.execute(); const rejected = assert.rejects(pending, error => error === refusal);
  try {
    await entered.promise; const file = join(f.paths.plansDir, 'plan.md');
    const bytes = await readFile(file), mtime = (await stat(file)).mtimeMs;
    assert.equal(bytes.toString(), f.input.content); assert.equal(f.ctx.plan, undefined);
    assert.deepEqual((await new DiscoveryPlanStore(f.paths).readIndex()).plans, []);
    release.resolve(); await rejected;
    assert.deepEqual(await readFile(file), bytes); assert.equal((await stat(file)).mtimeMs, mtime);
    assert.equal(f.ctx.plan, undefined); assert.equal(await f.native.getRecord('plan'), undefined);
    assert.equal((await f.execute()).data?.planId, 'plan'); assert.equal(indexWrites, 2);
    assert.equal(f.ctx.planCallCount, 2); assert.equal((await f.native.readIndex()).plans.length, 1);
  } finally { release.resolve(); await pending.catch(() => undefined); f.registry.unregister('session'); }
});

test('W5 4040 admitted plan write survives registry retirement while next call refuses before storage', async () => {
  const f = await fixture(), entered = deferred(), release = deferred(); let writes = 0;
  const write = f.native.writePlanMarkdown.bind(f.native);
  f.native.writePlanMarkdown = async (id, body) => { writes++; entered.resolve(); await release.promise; return write(id, body); };
  const pending = f.execute();
  try {
    await entered.promise; f.registry.unregister('session'); assert.deepEqual(f.registry.list(), []);
    await assert.rejects(f.execute(), /outside of an Always-On discovery turn/);
    assert.equal(writes, 1); assert.equal(f.ctx.planCallCount, 1); assert.equal(f.ctx.plan, undefined);
    release.resolve(); assert.equal((await pending).data?.planId, 'plan');
    assert.equal(publishedPlan(f.ctx)?.record.id, 'plan');
    assert.equal((await new DiscoveryPlanStore(f.paths).readIndex()).plans.length, 1);
    assert.equal(await f.native.readPlanMarkdown('plan'), f.input.content);
    assert.deepEqual(f.registry.list(), []);
  } finally { release.resolve(); await pending.catch(() => undefined); f.registry.unregister('session'); }
});
