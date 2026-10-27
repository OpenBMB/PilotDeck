import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { SopCall } from '../../src/sop/execution/SopExecutionClient.js';
import { createSopNodeExecutor } from '../../src/sop/execution/createSopNodeExecutor.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
function call(scope: string): SopCall {
  return { id: 'original-call', runId: 'original-run', executionId: 'original-execution', nodeId: 'original-node', invocation: 2, attempt: 3,
    scope, input: { value: 'original text', nested: { original: true } }, history: [], node: { instruction: 'Original instruction' },
    lease: { token: 'original-lease' } };
}

test('W5 2160 native SOP node template and explicit inline attachment refusal happen before session acquisition', async () => {
  const home = await mkdtemp(join(root, 'sop-input-boundary-'));
  const outside = join(home, 'outside.txt'); await writeFile(outside, 'outside original\n');
  let created = 0, defaults = 0, validated = 0;
  const execute = createSopNodeExecutor({ async validate() { validated++; },
    defaultModel() { defaults++; return { provider: 'local', model: 'default' }; },
    async createSession() { created++; assert.fail('Invalid input cannot acquire session'); } });
  const missing = call(join(home, 'template-scope')); missing.template = '{{absent}}';
  await assert.rejects(execute(missing, new AbortController().signal), /Unknown SOP template field: absent/);
  const attachment = call(join(home, 'attachment-scope')); attachment.input = { sopInlineAttachments: outside };
  await assert.rejects(execute(attachment, new AbortController().signal), /Attachment must remain inside the run project/);
  assert.equal(created, 0); assert.equal(validated, 2); assert.equal(defaults, 1);
  assert.equal(await readFile(outside, 'utf8'), 'outside original\n');
});

test('W5 2160 native SOP node preserves template history and original metadata while classifying missing or failed results', async () => {
  const home = await mkdtemp(join(root, 'sop-result-boundary-'));
  for (const mode of ['string', 'missing', 'failed'] as const) {
    const original = call(join(home, mode)); original.template = '{{value}} / {{nested}}';
    original.history = [{ role: 'user', content: [{ type: 'text', text: 'original history' }] }];
    original.allowedNextNodeIds = ['allowed-next']; original.approvalResponse = 'original approval';
    let disposed = 0, defaults = 0, submitted = 0;
    const execute = createSopNodeExecutor({ defaultModel(scope) { assert.equal(scope, original.scope); defaults++; return { provider: 'local', model: 'default' }; },
      async createSession(received) {
        assert.equal(received, original);
        return { abort() { assert.fail('No abort'); }, async dispose() { disposed++; },
          async *submit(input: { text: string }, options: { syntheticMessages: unknown[]; turnId: string; metadata: unknown; modelOverride: unknown }) {
            submitted++; assert.match(input.text, /original text \/ \{"original":true\}/);
            assert.match(input.text, /original approval/); assert.match(input.text, /allowed-next/);
            assert.equal(options.syntheticMessages, original.history); assert.equal(options.turnId, 'sop-original-call-3');
            assert.deepEqual(options.metadata, { sopRunId: 'original-run', sopCallId: 'original-call', sopAttempt: 3 });
            assert.deepEqual(options.modelOverride, { provider: 'local', model: 'default' });
            if (mode === 'string') yield { type: 'turn_completed', result: { type: 'success', usage: {},
              structuredOutput: JSON.stringify({ status: 'completed', output: { original: true }, nextNodeId: null, handoffText: null, slotUpdates: null }) } };
            if (mode === 'failed') yield { type: 'turn_completed', result: { type: 'error', usage: {}, stopReason: 'original stop', errors: ['original failure'] } };
          } } as never;
      } });
    const result = await execute(original, new AbortController().signal);
    assert.equal(disposed, 1); assert.equal(defaults, 1); assert.equal(submitted, 1);
    assert.deepEqual(result.model, { provider: 'local', model: 'default' });
    if (mode === 'string') assert.deepEqual(result, { status: 'completed', output: { original: true }, model: { provider: 'local', model: 'default' }, usage: {} });
    else {
      assert.equal(result.status, 'result_unknown');
      const error = result.error as Record<string, unknown>;
      assert.equal(error.code, mode === 'missing' ? 'SOP_NODE_RESULT_REQUIRED' : 'SOP_HOST_TURN_NOT_SUCCESSFUL');
      if (mode === 'failed') { assert.equal(error.stopReason, 'original stop'); assert.deepEqual(error.errors, ['original failure']); }
    }
  }
});

test('W5 2160 native SOP node abort and exceptional submit dispose the original acquired session exactly once', async () => {
  const home = await mkdtemp(join(root, 'sop-session-boundary-'));
  for (const mode of ['preabort', 'submit-refusal', 'dispose-refusal'] as const) {
    const original = call(join(home, mode)), controller = new AbortController();
    const failure = new Error('original ' + mode), cleanup = new Error('original disposal');
    let disposed = 0, submitted = 0, aborted = 0;
    if (mode === 'preabort') controller.abort(failure);
    const execute = createSopNodeExecutor({ defaultModel: () => ({ provider: 'local', model: 'default' }),
      async createSession() { return { abort() { aborted++; }, async dispose() { disposed++; if (mode === 'dispose-refusal') throw cleanup; },
        async *submit() { submitted++; throw failure; } } as never; } });
    await assert.rejects(execute(original, controller.signal), error => error === (mode === 'dispose-refusal' ? cleanup : failure));
    assert.equal(disposed, 1); assert.equal(submitted, mode === 'preabort' ? 0 : 1);
    controller.abort(); assert.equal(aborted, 0, 'original abort listener removed after session disposal');
  }
});
