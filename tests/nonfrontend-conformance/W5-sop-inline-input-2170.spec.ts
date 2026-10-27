import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, realpath, stat, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { SopCall } from '../../src/sop/execution/SopExecutionClient.js';
import { createSopNodeExecutor } from '../../src/sop/execution/createSopNodeExecutor.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 2170 native SOP recursively resolves only explicit local inline text while preserving ordinary references input and source', async () => {
  const home = await mkdtemp(join(root, 'sop-inline-')), source = join(home, 'original.txt'), link = join(home, 'inside-link.txt');
  await writeFile(source, 'original inline text\n'); await symlink(source, link);
  const sourceMtime = (await stat(source)).mtimeMs, resolved = await realpath(source);
  const input = { ordinary: { path: '/never-read/reference.txt', name: 'reference.txt' }, nested: [
    { sopInlineAttachments: { path: source, name: 'selected.txt', original: true } },
    { child: { sopInlineAttachments: [link] } },
  ] };
  const before = structuredClone(input);
  const call: SopCall = { id: 'inline-call', runId: 'inline-run', executionId: 'inline-execution', nodeId: 'inline-node', invocation: 1,
    attempt: 1, scope: home, input, history: [], node: { instruction: 'Original inline instruction' },
    model: { provider: 'local', model: 'explicit' }, lease: { token: 'unused' } };
  let disposed = 0, created = 0;
  const execute = createSopNodeExecutor({ defaultModel() { assert.fail('Explicit model'); }, async createSession(original) {
    created++; assert.equal(original, call);
    return { abort() { assert.fail('No abort'); }, async dispose() { disposed++; }, async *submit(message: { text: string }) {
      const received = JSON.parse(message.text.slice(message.text.indexOf('Input:\n') + 'Input:\n'.length));
      const content = [{ type: 'text', text: `<attachment path="${resolved}">\noriginal inline text\n\n</attachment>` }];
      assert.deepEqual(received, { ordinary: input.ordinary, nested: [
        { path: source, name: 'selected.txt', original: true, content }, { child: [{ path: link, content }] },
      ] });
      yield { type: 'turn_completed', result: { type: 'success', usage: {}, structuredOutput: { status: 'completed', output: 'original' } } };
    } } as never;
  } });
  const result = await execute(call, new AbortController().signal);
  assert.equal(result.status, 'completed'); assert.equal(created, 1); assert.equal(disposed, 1);
  assert.deepEqual(input, before); assert.equal(await readFile(source, 'utf8'), 'original inline text\n');
  assert.equal((await stat(source)).mtimeMs, sourceMtime); assert.equal(await realpath(link), resolved);
});
