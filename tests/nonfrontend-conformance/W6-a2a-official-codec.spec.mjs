import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { mapA2AMessage, mapA2AArtifactUpdate, mapA2ATaskArtifacts } from '../../src/adapters/a2a/A2AContentMapper.ts';

assert.ok(process.env.W6_A2A_CODEC_ENTRY);
const sdk = await import(pathToFileURL(process.env.W6_A2A_CODEC_ENTRY).href);
const roundtrip = (codec, value) => JSON.parse(JSON.stringify(codec.toJSON(codec.fromJSON(value))));
const message = { messageId: 'original-message', contextId: 'original-context', taskId: 'original-task',
  role: 'ROLE_AGENT', parts: [{ text: 'first' }, { url: 'file:///not-read/image.png', filename: 'image.png', mediaType: 'image/png' },
    { raw: 'YQ==', mediaType: 'application/octet-stream' }, { data: { nested: ['original', 2] } }],
  metadata: { source: { id: 'original' } }, extensions: ['urn:original'], referenceTaskIds: ['other-original-task'] };

test('official A2A codec message wire maps exact identities ordered content and detached metadata', () => {
  const before = structuredClone(message);
  const wire = roundtrip(sdk.Message, message);
  assert.deepEqual(wire, message);
  const output = mapA2AMessage(wire);
  assert.equal(output.ok, true);
  assert.deepEqual(output.value.source, { kind: 'message', messageId: message.messageId, contextId: message.contextId,
    taskId: message.taskId, referenceTaskIds: message.referenceTaskIds, metadata: message.metadata, extensions: message.extensions });
  assert.deepEqual(output.value.parts.map(part => [part.index, part.content, part.value]),
    [[0, 'text', 'first'], [1, 'url', message.parts[1].url], [2, 'raw', 'YQ=='], [3, 'data', { nested: ['original', 2] }]]);
  assert.deepEqual(output.value.canonical.content, [{ type: 'text', text: 'first' },
    { type: 'text', text: '[Remote resource reference]\nURI: file:///not-read/image.png\nFilename: image.png\nMedia type: image/png' },
    { type: 'text', text: '[Inline resource content]\nBase64: YQ==\nMedia type: application/octet-stream' },
    { type: 'text', text: '{"nested":["original",2]}' }]);
  output.value.source.metadata.source.id = 'changed';
  output.value.parts[3].value.nested.push('changed');
  assert.deepEqual(wire, before);
  assert.deepEqual(message, before);
  assert.deepEqual(output.value.usage, { availability: 'unavailable' });
});

test('official A2A codec user defaults and artifact boolean omission retain local meaning', () => {
  const userWire = roundtrip(sdk.Message, { messageId: 'original-user', role: 'ROLE_USER', parts: [{ text: 'input' }] });
  assert.deepEqual(userWire, { messageId: 'original-user', role: 'ROLE_USER', parts: [{ text: 'input' }] });
  const user = mapA2AMessage(userWire);
  assert.equal(user.ok, true);
  assert.equal(user.value.canonical.role, 'user');
  assert.equal(Object.hasOwn(user.value.source, 'taskId'), false);
  for (const append of [false, true]) {
    for (const lastChunk of [false, true]) {
      const wire = roundtrip(sdk.TaskArtifactUpdateEvent, { taskId: 'original-task', contextId: 'original-context',
        artifact: { artifactId: 'original-artifact', parts: [{ text: 'delta' }] }, append, lastChunk,
        metadata: { original: 'event' } });
      assert.equal(Object.hasOwn(wire, 'append'), append);
      assert.equal(Object.hasOwn(wire, 'lastChunk'), lastChunk);
      const result = mapA2AArtifactUpdate(wire);
      assert.equal(result.ok, true);
      assert.equal(result.value.source.append, append);
      assert.equal(result.value.source.lastChunk, lastChunk);
      assert.equal(result.value.source.artifactId, 'original-artifact');
      assert.deepEqual(result.value.source.eventMetadata, { original: 'event' });
      assert.equal(Object.hasOwn(result.value, 'status'), false);
      assert.equal(Object.hasOwn(result.value, 'receipt'), false);
    }
  }
});

test('official A2A task codec preserves original status history and artifact snapshot mapping', () => {
  const original = { id: 'original-task', contextId: 'original-context',
    status: { state: 'TASK_STATE_COMPLETED', message }, history: [message],
    artifacts: [{ artifactId: 'original-artifact', name: 'Output', description: 'original description',
      parts: [{ data: { original: true } }], metadata: { original: 'artifact' }, extensions: ['urn:artifact'] }] };
  const wire = roundtrip(sdk.Task, original);
  const before = structuredClone(wire);
  const result = mapA2ATaskArtifacts(wire);
  assert.equal(result.ok, true);
  assert.equal(result.value.kind, 'supported');
  assert.equal(result.value.taskId, 'original-task');
  assert.equal(result.value.contextId, 'original-context');
  assert.equal(result.value.statusMessage.source.messageId, 'original-message');
  assert.equal(result.value.history[0].source.messageId, 'original-message');
  assert.equal(result.value.artifacts[0].artifactId, 'original-artifact');
  assert.deepEqual(result.value.artifacts[0].canonical.content, [{ type: 'text', text: '{"original":true}' }]);
  assert.deepEqual(result.value.artifacts[0].metadata, { original: 'artifact' });
  assert.equal(Object.hasOwn(result.value, 'receipt'), false);
  assert.deepEqual(wire, before);
});

test('official A2A codec is not a validator and local guards reject original malformed wire', () => {
  const malformed = { messageId: 'original-message', contextId: 'original-context', role: 'ROLE_AGENT',
    parts: [{ text: 'first', url: 'https://not-read.invalid/second' }] };
  assert.equal(mapA2AMessage(malformed).ok, false);
  const normalized = roundtrip(sdk.Message, malformed);
  assert.deepEqual(normalized.parts, [{ text: 'first' }]);
  assert.equal(mapA2AMessage(normalized).ok, true, 'normalization discarded the original oneof conflict');
  const unknownRole = roundtrip(sdk.Message, { ...malformed, parts: [{ text: 'x' }], role: 'FUTURE_ROLE' });
  assert.equal(unknownRole.role, 'UNRECOGNIZED');
  assert.equal(mapA2AMessage(unknownRole).ok, false);
  const missingIdentity = roundtrip(sdk.Message, { role: 'ROLE_USER', parts: [{ text: 'x' }] });
  assert.equal(mapA2AMessage(missingIdentity).ok, false);
  const numericText = { ...malformed, parts: [{ text: 7 }] };
  assert.equal(mapA2AMessage(numericText).ok, false);
  assert.deepEqual(roundtrip(sdk.Message, numericText).parts, [{ text: '7' }]);
  console.log('W6_A2A_CODEC_BOUNDARY ' + JSON.stringify({ packageVersion: '1.3.0', protocol: 'A2A1.0 ProtoJSON',
    oneofConflictDroppedByCodec: true, numericTextCoercedByCodec: true, unknownRoleRejectedLocally: true,
    limit: 'Finite official codec/output mapping only;not codec-as-validator,full official peer,generated TS/SDK closure or pinned source commit correspondence.' }));
});
