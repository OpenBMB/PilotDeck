import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { readWebSessionMessages, readSubagentWebMessages } from '../../src/web/server/readSessionMessages.ts';

const entry = { type: 'durable_message', sessionId: 'child', turnId: 'turn', sequence: 1, createdAt: '2026-10-23T00:00:00.000Z', message: { role: 'assistant', content: [{ type: 'text', text: 'original child output' }] } };
async function fixture() {
  const root = await mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'history-path-')); const chatDir = path.join(root, 'chats'); const outside = path.join(root, 'outside');
  await mkdir(chatDir); await mkdir(outside); await writeFile(path.join(outside, 'external.jsonl'), JSON.stringify(entry) + '\n');
  await writeFile(path.join(chatDir, 'internal.jsonl'), JSON.stringify(entry) + '\n');
  await symlink(path.join(outside, 'external.jsonl'), path.join(chatDir, 'external-link.jsonl'));
  await symlink(outside, path.join(chatDir, 'external-dir'));
  await symlink(path.join(chatDir, 'internal.jsonl'), path.join(chatDir, 'internal-link.jsonl'));
  const storage = { chatDir, transcriptPath: path.join(chatDir, 'parent.jsonl'), async readTranscript() { return { entries: [], diagnostics: [] }; } };
  const options = { projectRoot: path.join(root, 'project'), pilotHome: path.join(root, 'home'), storage, sessionCatalog: { async list() { return []; } } };
  const read = relativeTranscriptPath => readWebSessionMessages({ sessionKey: 'background', sessionKind: 'background_task', relativeTranscriptPath }, options);
  return { root, chatDir, storage, options, read, async close() { await rm(root, { recursive: true, force: true }); } };
}

for (const target of ['external-link.jsonl', 'external-dir/external.jsonl']) test(`Web background history refuses external realpath ${target}`, async () => {
  const f = await fixture(); try { await assert.rejects(f.read(target), /outside the project transcript directory/); } finally { await f.close(); }
});

test('Web sidechain fallback refuses external realpath from original parent reference', async () => {
  const f = await fixture();
  f.storage.readTranscript = async () => ({ entries: [{ type: 'subagent_started', sessionId: 'parent', turnId: 'turn', sequence: 1, createdAt: entry.createdAt, subagentId: 'child', subagentType: 'explore', promptPreview: '', promptTruncated: false, transcriptRelativePath: 'external-link.jsonl' }], diagnostics: [] });
  try { await assert.rejects(readSubagentWebMessages({ sessionKey: 'parent', subagentId: 'child' }, f.options), /outside the project transcript directory/); } finally { await f.close(); }
});

test('Web background history retains internal symlink and selected symlink root', async () => {
  const f = await fixture();
  try {
    assert.equal((await f.read('internal-link.jsonl')).messages[0].text, 'original child output');
    const selected = path.join(f.root, 'selected'); await symlink(f.chatDir, selected);
    f.storage.chatDir = selected; f.storage.transcriptPath = path.join(selected, 'parent.jsonl');
    assert.equal((await f.read('internal.jsonl')).messages[0].text, 'original child output');
  } finally { await f.close(); }
});

test('Web relative history retains missing transcript and lexical refusal behavior', async () => {
  const f = await fixture();
  try {
    assert.equal((await f.read('missing.jsonl')).total, 0);
    await assert.rejects(f.read('../outside/external.jsonl'), /outside the project transcript directory/);
    await assert.rejects(f.read('/absolute.jsonl'), /relative path/);
    await assert.rejects(f.read('internal.txt'), /outside the project transcript directory/);
  } finally { await f.close(); }
});

test('Web history permits local dot-dot-prefixed filename without accepting a parent segment', async () => {
  const f = await fixture();
  try {
    await writeFile(path.join(f.chatDir, '..notes.jsonl'), JSON.stringify(entry) + '\n');
    assert.equal((await f.read('..notes.jsonl')).messages[0].text, 'original child output');
    await assert.rejects(f.read('../outside/external.jsonl'), /outside the project transcript directory/);
  } finally { await f.close(); }
});
