import assert from "node:assert/strict";
import { JsonFileSessionProjectionCheckpointStore } from "../../src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.js";
const [path, sessionId] = process.argv.slice(2);
assert.ok(path && sessionId);
const checkpoint = await new JsonFileSessionProjectionCheckpointStore({ path,
  onError(error) { throw error; } }).load(sessionId);
assert.ok(checkpoint);
assert.equal(checkpoint.sessionId, sessionId);
process.stdout.write(JSON.stringify({ pid: process.pid, checkpoint }));
