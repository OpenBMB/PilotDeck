import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.ts';

const [phase, root, evidencePath] = process.argv.slice(2);
assert.ok(phase === 'write' || phase === 'cold');
assert.ok(root && evidencePath);

const sessionId = 'w1-accepted-owner';
const turnId = 'accepted-turn';
const options = { projectRoot: root, pilotHome: root, sessionId };

function parseRows(bytes) {
  return bytes.trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
}

if (phase === 'write') {
  const storage = createAgentProjectSessionStorage(options);
  const original = storage.persistence.append.bind(storage.persistence);
  const lost = Object.assign(new Error('original accepted_input append ACK lost'), { code: 'RESULT_UNKNOWN' });
  let appendAttempts = 0;
  try {
    storage.persistence.append = async entry => {
      await original(entry);
      if (entry.type === 'accepted_input') {
        appendAttempts++;
        throw lost;
      }
    };
    await assert.rejects(
      storage.transcript.recordAcceptedInput(sessionId, turnId, [
        { role: 'user', content: [{ type: 'text', text: 'native accepted input' }] },
      ]),
      error => error === lost,
    );
    const bytes = await readFile(storage.transcriptPath, 'utf8');
    const rows = parseRows(bytes);
    assert.equal(rows.filter(row => row.type === 'accepted_input').length, 1);
    assert.equal(rows.filter(row => row.type === 'tool_result').length, 0);
    assert.equal(appendAttempts, 1);
    await writeFile(evidencePath, JSON.stringify({
      sessionId, turnId, transcriptPath: storage.transcriptPath, bytes,
      acceptedRows: rows.filter(row => row.type === 'accepted_input').length,
      toolResultRows: rows.filter(row => row.type === 'tool_result').length,
      appendAttempts, ack: 'RESULT_UNKNOWN', durableEffect: 'accepted_input',
      oracle: 'accepted_input_only; tool_result intentionally not exercised',
    }));
    console.log(JSON.stringify({ phase, acceptedRows: 1, toolResultRows: 0, appendAttempts, ack: 'RESULT_UNKNOWN' }));
  } finally {
    await storage.dispose().catch(() => {});
  }
  process.exitCode = 0;
} else {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const storage = createAgentProjectSessionStorage(options);
  let appendAttempts = 0;
  const original = storage.persistence.append.bind(storage.persistence);
  storage.persistence.append = async entry => {
    appendAttempts++;
    return original(entry);
  };
  try {
    const restored = await storage.restore();
    const bytes = await readFile(evidence.transcriptPath, 'utf8');
    const rows = parseRows(bytes);
    assert.equal(restored.entries.filter(row => row.type === 'accepted_input').length, 1);
    assert.equal(rows.filter(row => row.type === 'accepted_input').length, 1);
    assert.equal(rows.filter(row => row.type === 'tool_result').length, 0);
    assert.equal(bytes, evidence.bytes);
    assert.equal(appendAttempts, 0);
    assert.equal(evidence.acceptedRows, 1);
    assert.equal(evidence.toolResultRows, 0);
    console.log(JSON.stringify({ phase, acceptedRows: 1, toolResultRows: 0, appendAttempts, replayCount: 0,
      coldRecovery: 'confirmed_saved_commit', oracle: 'accepted_input_only' }));
  } finally {
    await storage.dispose();
  }
  process.exitCode = 0;
}
