import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = readFileSync('ui/server/routes/agent.js', 'utf8');
const collectorSource = source.slice(source.indexOf('class ResponseCollector {'),
  source.indexOf('// ===============================\n// External API Endpoint'));
assert.ok(collectorSource.includes('getAssistantMessages()'));
const ResponseCollector = runInNewContext(`${collectorSource}\nResponseCollector`, { logUiServerCatch() {} });

const bridge = readFileSync('ui/server/pilotdeck-bridge.js', 'utf8');
const mapperSource = bridge.slice(bridge.indexOf('export function gatewayEventToFrames('),
  bridge.indexOf('function createSubagentStatusFrames('));
const messageSource = readFileSync('ui/server/pilotdeck-message.js', 'utf8');
const normalizeSource = messageSource.slice(messageSource.indexOf('export function createNormalizedMessage('),
  messageSource.indexOf('export function createOptimisticUserFrames('));
const gatewayEventToFrames = runInNewContext(`${normalizeSource.replace('export ', '')}\n${mapperSource.replace('export ', '')}\ngatewayEventToFrames`, {
  generateMessageId: () => 'fixture-message',
});
const canonicalFrames = gatewayEventToFrames({ type: 'assistant_block', kind: 'text',
  blockId: 'answer', text: 'feat: preserve generated answer' }, 'web:fixture', 'pilotdeck');

test('canonical final block replay retains position and equal distinct blocks without incremental duplication', () => {
  const collector = new ResponseCollector(1);
  collector.send({ kind: 'stream_delta', blockId: 'answer', content: 'incremental' });
  for (const frame of canonicalFrames) { collector.send(frame); collector.send(frame); }
  collector.send({ ...canonicalFrames[0], blockId: 'second' });
  const messages = collector.getAssistantMessages();
  assert.equal(messages.length, 2);
  assert.equal(messages.map(message => message.message.content[0].text).join('|'),
    'feat: preserve generated answer|feat: preserve generated answer');
});

test('nonstreaming Agent response retains actual Gateway assistant frame', () => {
  const collector = new ResponseCollector(1);
  for (const frame of canonicalFrames) collector.send(frame);
  assert.equal(collector.getAssistantMessages().length, 1);
});

test('Git commit-message writer retains actual Gateway assistant frame', async () => {
  const git = readFileSync('ui/server/routes/git.js', 'utf8');
  const generationSource = git.slice(git.indexOf('async function generateCommitMessageWithAI('),
    git.indexOf('// Get remote status (ahead/behind'));
  assert.ok(generationSource.includes('function cleanCommitMessage('));
  const generate = runInNewContext(`${generationSource}\ngenerateCommitMessageWithAI`, {
    runChatViaGateway: async (_prompt, _options, writer) => {
      writer.send({ kind: 'stream_delta', content: 'incremental', blockId: 'answer' });
      for (const frame of canonicalFrames) { writer.send(frame); writer.send(frame); }
    }, console: { log() {}, error() {} },
  });
  assert.equal(await generate(['a.js'], 'fixture diff', 'pilotdeck', '/virtual/w6'),
    'feat: preserve generated answer');
});

for (const encoded of [false, true]) {
  test(`nonstreaming Agent response retains ${encoded ? 'serialized' : 'object'} assistant frame`, () => {
    const collector = new ResponseCollector(1);
    const assistant = { type: 'assistant', message: { content: [{ type: 'text', text: 'visible answer' }] } };
    const frame = { type: 'pilotdeck-response', data: assistant };
    collector.send(encoded ? JSON.stringify(frame) : frame);
    const messages = collector.getAssistantMessages();
    assert.equal(messages.length, 1);
    assert.equal(messages[0].message.content[0].text, 'visible answer');
  });
}
