import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAgentProjectSessionStorage } from '../../../src/session/storage/ProjectSessionStorage.js';
import { commitTranscript } from '../../../src/agent/runtime/context/CommitReceipt.js';

const input = JSON.parse(await readFile(process.argv[2], 'utf8'));
assert.notEqual(process.pid, input.parentPid);
const storage = createAgentProjectSessionStorage(input.storageOptions);
let appends = 0, saves = 0;
try {
  await storage.restore();
  storage.persistence.append = async () => { appends++; assert.fail('Cold confirmation must be read-only'); };
  const receipt = await commitTranscript(storage.transcript, input.entry.runtimeCommit.operationId, input.entry.message,
    () => { saves++; assert.fail('Original committed message must not be saved again'); }, {
      sessionId: input.storageOptions.sessionId, turnId: input.turnId,
      expectedEntries: [{ type: input.entry.type, message: input.entry.message }],
    });
  assert.deepEqual([appends, saves], [0, 0]);
  console.log(JSON.stringify({ pid: process.pid, appends, saves, receipt }));
} finally {
  await storage.dispose();
}
