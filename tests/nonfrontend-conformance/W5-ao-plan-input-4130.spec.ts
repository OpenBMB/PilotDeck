import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { AlwaysOnRunContextRegistry, type DiscoveryRunContext } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { createAlwaysOnDiscoveryPlanTool } from '../../src/always-on/tool/AlwaysOnDiscoveryPlanTool.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
test('W5 4130 admitted plan command retains original metadata with parsed body across native Markdown wait', async t => {
  const home = await mkdtemp(join(root!, 'plan-input-')), projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }), native = new DiscoveryPlanStore(paths);
  const registry = new AlwaysOnRunContextRegistry(), now = new Date('2026-10-23T00:00:00Z');
  const ctx: DiscoveryRunContext = { kind: 'discovery', sessionKey: 'session', runId: 'run', projectKey, paths, startedAt: now, planStore: native, planCallCount: 0 };
  registry.register(ctx);
  const entered = deferred(), release = deferred(); let writes = 0, upserts = 0;
  const write = native.writePlanMarkdown.bind(native), upsert = native.upsert.bind(native);
  native.writePlanMarkdown = async (id, body) => { writes++; entered.resolve(); await release.promise; return write(id, body); };
  native.upsert = async record => { upserts++; return upsert(record); };
  const tool = createAlwaysOnDiscoveryPlanTool({ runContexts: registry, now: () => now });
  const content = `# Original plan\n> Always-On Discovery Plan\n> id: plan\n> sourceRunId: run\n> createdAt: ${now.toISOString()}\n> projectRoot: ${projectKey}\n> dedupeKey: original\n\n## Summary\nOriginal summary.\n\n## Rationale\nOriginal rationale.\n\n## Context Signals\n- Original signal.\n\n## Proposed Change\nUpdate the local fixture.\n\n## Execution Steps\n1. Update the local fixture.\n\n## Verification\n- Run the focused assertion.\n`;
  const input = { title: 'Original title', summary: 'Original summary', rationale: 'Original rationale', dedupeKey: 'original', content };
  const pending = tool.execute(input, { sessionId: 'session' } as never);
  try {
    await entered.promise; assert.equal(ctx.plan, undefined); assert.equal(upserts, 0);
    assert.deepEqual((await new DiscoveryPlanStore(paths).readIndex()).plans, []);
    input.title = 'Late title'; input.summary = 'Late summary'; input.rationale = 'Late rationale'; input.dedupeKey = 'late'; input.content = 'Late invalid body';
    release.resolve(); const result = await pending;
    const cold = new DiscoveryPlanStore(paths), record = await cold.getRecord('plan');
    assert.equal(result.data?.planId, 'plan'); assert.equal(await cold.readPlanMarkdown('plan'), content);
    assert.equal(writes, 1); assert.equal(upserts, 1); assert.equal(ctx.planCallCount, 1);
    assert.equal(record?.sourceRunId, 'run');
    t.diagnostic(JSON.stringify({ original_title: 'Original title', stored_title: record?.title, stored_summary: record?.summary,
      stored_dedupe: record?.dedupeKey, original_body_persisted: true, writes, upserts }));
    assert.equal(record?.title, 'Original title', 'One admitted plan must not combine original parsed body with late caller metadata');
    assert.equal(record?.summary, 'Original summary'); assert.equal(record?.rationale, 'Original rationale'); assert.equal(record?.dedupeKey, 'original');
  } finally { release.resolve(); await pending; registry.unregister('session'); }
});
